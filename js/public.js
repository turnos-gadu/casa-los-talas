import {
  REFERENCE_LOCATION_INTRO,
  REFERENCE_MAP_URL,
  REVIEW_PHOTOS_BUCKET,
  REVIEW_PHOTO_LIMITS,
  categoryLabel,
  cleanLine,
  formatNumber,
  getGalleryCategories,
  isAllowedMapEmbed,
  isAllowedMapLink,
  looksLikeSecretKey,
  modeLabel,
  normalizeContent,
  normalizePhotoRow,
  normalizeReviewInput,
  normalizeReviewRow,
  nearbyDraftSuggestions,
  resolvePhotoUrl,
  safeReviewPhotoSignedUrl,
  telHref,
  toParagraphs,
  validateContent,
  whatsAppHref,
  youtubeEmbedUrl,
  youtubeWatchUrl,
} from "./schema.js";
import { demoContent, demoPhotos } from "./demo.js";
import { describeReviewPhotoError, prepareReviewPhoto } from "./images.js";
import { icon } from "./icons.js";
import {
  announce,
  debounce,
  el,
  focusWithoutScroll,
  lockScroll,
  prefersReducedMotion,
  setChildren,
} from "./dom.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const state = {
  config: { supabaseUrl: "", supabaseKey: "", demo: true },
  content: null,
  photos: [],
  galleryPhotos: [],
  categories: [],
  filtered: [],
  category: "all",
  galleryIndex: 0,
  lightboxIndex: 0,
  lightboxTrigger: null,
  swipe: null,
  isDemo: false,
  hasWhatsApp: false,
  whatsappIsExample: false,
  reviews: [],
  reviewsLoading: false,
  reviewsError: false,
  reviewSubmitting: false,
  reviewReadyAt: 0,
  reviewPhotos: [],
  reviewPhotosBusy: false,
  lightboxSource: "gallery",
  reviewLightboxItems: [],
  publicClient: null,
};
let scrollFrame = 0;
let whatsappRevealTimer = 0;
let whatsappRevealReady = false;
let factItems = [];
let activeFactIndex = -1;
let reviewPhotoSequence = 0;
const REVIEW_MIN_FILL_MS = 1800;
const REVIEW_COOLDOWN_MS = 60000;
const REVIEW_STORAGE_KEY = "casa-las-talas-review-last";
const REVIEW_PHOTO_URL_TTL_SECONDS = 3600;
const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

function readConfig() {
  const raw = globalThis.__CASA_CONFIG__;
  if (!raw || typeof raw !== "object") return { invalid: true, supabaseUrl: "", supabaseKey: "", demo: false };
  const supabaseUrl = typeof raw.supabaseUrl === "string" ? raw.supabaseUrl.trim() : "";
  const supabaseKey = typeof raw.supabaseKey === "string" ? raw.supabaseKey.trim() : "";
  if (looksLikeSecretKey(supabaseKey)) {
    return { invalid: true, supabaseUrl: "", supabaseKey: "", demo: false };
  }
  if (!supabaseUrl && !supabaseKey) return { supabaseUrl: "", supabaseKey: "", demo: true };
  if (!supabaseUrl || !supabaseKey) return { invalid: true, supabaseUrl: "", supabaseKey: "", demo: false };
  try {
    const url = new URL(supabaseUrl);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co") || url.username || url.password) {
      return { invalid: true, supabaseUrl: "", supabaseKey: "", demo: false };
    }
  } catch {
    return { invalid: true, supabaseUrl: "", supabaseKey: "", demo: false };
  }
  return { supabaseUrl, supabaseKey, demo: false };
}

function initIcons() {
  for (const slot of $$("[data-icon]")) {
    if (slot.childElementCount > 0) continue;
    slot.append(icon(slot.dataset.icon, { size: slot.dataset.iconSize ? Number(slot.dataset.iconSize) : 20 }));
  }
}

function createReader(config) {
  const library = globalThis.supabase;
  if (!library || typeof library.createClient !== "function") {
    throw Object.assign(new Error("Supabase no está disponible."), { code: "library" });
  }
  return library.createClient(config.supabaseUrl, config.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function sortPhotos(photos) {
  return photos.slice().sort((a, b) => a.sort_order - b.sort_order || String(a.created_at).localeCompare(String(b.created_at)));
}

async function loadModel(config) {
  if (config.demo) {
    const demo = structuredClone(demoContent);
    demo.location.mapInput = REFERENCE_MAP_URL;
    demo.location.mapEmbedUrl = "";
    demo.location.mapLink = REFERENCE_MAP_URL;
    demo.location.intro = REFERENCE_LOCATION_INTRO;
    demo.location.nearby = nearbyDraftSuggestions();
    return {
      kind: "ready",
      isDemo: true,
      content: normalizeContent(demo),
      photos: sortPhotos(demoPhotos.map((row) => normalizePhotoRow(row, { forPublic: true })).filter(Boolean)),
    };
  }

  const client = createReader(config);
  const [contentResult, photosResult] = await Promise.all([
    client.from("site_content").select("content,version").eq("id", 1).maybeSingle(),
    client
      .from("photos")
      .select("id,storage_path,category,title,description,sort_order,created_at")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);
  if (contentResult.error || photosResult.error) {
    throw Object.assign(new Error("No se pudo consultar Supabase."), { code: "data" });
  }
  if (!contentResult.data) return { kind: "empty" };

  const content = normalizeContent(contentResult.data.content);
  if (validateContent(content).length > 0) return { kind: "empty" };
  const photos = sortPhotos(
    (photosResult.data ?? []).map((row) => normalizePhotoRow(row, { forPublic: true })).filter(Boolean),
  );
  return { kind: "ready", content, photos, isDemo: false };
}

function syncStickyHeaderOffset() {
  const header = $("#site-header");
  if (!header) return;
  const height = Math.ceil(header.getBoundingClientRect().height);
  if (height > 0) document.documentElement.style.setProperty("--site-header-height", `${height}px`);
}

function isFooterInView() {
  const footer = $("#site-footer");
  if (!footer || footer.hidden) return false;
  const rect = footer.getBoundingClientRect();
  return rect.top < window.innerHeight && rect.bottom > 0;
}

function syncBackToTop() {
  const button = $("#back-to-top");
  if (!button) return;
  const show = !$("#contenido").hidden && window.scrollY > window.innerHeight * 0.7 && !isFooterInView();
  button.hidden = !show;
  button.classList.toggle("is-visible", show);
}

function showState(kind) {
  $("#page-loader").hidden = true;
  $("#site-header").hidden = true;
  $("#back-to-top").hidden = true;
  $("#contenido").hidden = true;
  $("#site-footer").hidden = true;
  $("#whatsapp-float").hidden = true;
  $("#whatsapp-float").classList.remove("is-visible");
  window.clearTimeout(whatsappRevealTimer);
  whatsappRevealTimer = 0;
  whatsappRevealReady = false;
  $("#empty-state").hidden = kind !== "empty";
  $("#fatal-state").hidden = kind !== "fatal";
  document.documentElement.classList.remove("is-locked");
}

function showSite() {
  $("#page-loader").hidden = true;
  $("#empty-state").hidden = true;
  $("#fatal-state").hidden = true;
  $("#site-header").hidden = false;
  $("#contenido").hidden = false;
  $("#site-footer").hidden = false;
  document.body.dataset.ready = "true";
  syncStickyHeaderOffset();
  syncBackToTop();
  syncFloatingVisibility();
}

function setBrand(content) {
  const name = content.brand.name || "Casa Los Talas";
  const tagline = content.brand.tagline || "Alquiler temporario";
  for (const node of $$("[data-brand-name]")) node.textContent = name;
  for (const node of $$("[data-brand-tagline]")) node.textContent = tagline;
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase("es-AR") || "C";
  for (const node of $$("[data-brand-initial]")) node.textContent = initial;
  document.title = content.brand.tagline ? `${name} · ${tagline}` : name;
  const description = content.hero.description || content.about.body || "";
  const meta = $('meta[name="description"]');
  if (meta) meta.setAttribute("content", cleanLine(description, 160));
  const ogTitle = $('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute("content", document.title);
  const ogDescription = $('meta[property="og:description"]');
  if (ogDescription) ogDescription.setAttribute("content", cleanLine(description, 180));
  const loaderBrand = $(".page-loader__brand");
  if (loaderBrand) loaderBrand.textContent = name;
}

const FACT_LOCAL_ICON_PATHS = Object.freeze({
  pool: [
    "M7 3v15M11 3v15M7 7h4M7 12h4",
    "M3 19c1.5 0 1.5-1.2 3-1.2s1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2",
  ],
  grill: [
    "M4 9h16v5H4z",
    "M8 9v5M12 9v5M16 9v5",
    "M6 14l-1 6M18 14l1 6",
    "M8 5c1-1 .8-2.2 0-3M12 5c1-1 .8-2.2 0-3M16 5c1-1 .8-2.2 0-3",
  ],
  wifi: [
    "M3.5 8.8a13.5 13.5 0 0 1 17 0",
    "M6.7 12.2a8.7 8.7 0 0 1 10.6 0",
    "M9.8 15.5a4 4 0 0 1 4.4 0",
    "M12 19h.01",
  ],
  kitchen: [
    "M6 3h12v18H6z",
    "M6 10h12",
    "M9 6v1.5M9 13v2.5",
  ],
  tv: [
    "M4 5h16v12H4z",
    "M10 8.5l4.5 2.5-4.5 2.5z",
    "M8 21h8",
  ],
  heating: [
    "M12 3c1.2 3 4.8 4.7 4.8 8.7a4.8 4.8 0 0 1-9.6 0c0-1.9.8-3.2 1.8-4.4.4 1.4.9 2.4 1.8 3.1 0-2.6.3-4.7 1.2-7.4Z",
    "M12 20.5a2.3 2.3 0 0 1-2.3-2.3c0-1.4 1.1-2.2 2.3-3.6 1.2 1.4 2.3 2.2 2.3 3.6a2.3 2.3 0 0 1-2.3 2.3Z",
  ],
  garden: [
    "M12 21v-8",
    "M12 13c0-4 2.8-6.5 7-6.5 0 3.9-2.5 6.5-7 6.5Z",
    "M12 17c0-3.1-2.2-5.3-6.2-5.3 0 3.2 2.1 5.3 6.2 5.3Z",
    "M5 21h14",
  ],
  playground: [
    "M4 12h7v8H4z",
    "M11 8h8v12h-8z",
    "M15 4h5v5h-5z",
  ],
  pets: [
    "M5.6 14.4a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z",
    "M8.6 10.4a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z",
    "M15.4 10.4a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z",
    "M18.4 14.4a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z",
    "M8 20.3c-1.9-.5-2.4-2.5-1.3-4 1.2-1.6 3.1-2.8 5.3-2.8s4.1 1.2 5.3 2.8c1.1 1.5.6 3.5-1.3 4-1.3.3-2.6.5-4 .5s-2.7-.2-4-.5Z",
  ],
  river: [
    "M3 7c1.5 0 1.5-1.2 3-1.2S7.5 7 9 7s1.5-1.2 3-1.2S13.5 7 15 7s1.5-1.2 3-1.2S19.5 7 21 7",
    "M3 12c1.5 0 1.5-1.2 3-1.2S7.5 12 9 12s1.5-1.2 3-1.2 1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2",
    "M3 17c1.5 0 1.5-1.2 3-1.2S7.5 17 9 17s1.5-1.2 3-1.2 1.5 1.2 3 1.2 1.5-1.2 3-1.2 1.5 1.2 3 1.2",
  ],
  linens: [
    "M4.5 9h15v5h-15z",
    "M4.5 14h15v5h-15z",
    "M8 9v5M8 14v5",
  ],
});

function createFactIcon(name) {
  const paths = FACT_LOCAL_ICON_PATHS[name];
  if (!paths) return icon(name, { size: 22 });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "22");
  svg.setAttribute("height", "22");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.classList.add("icon");
  for (const d of paths) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

function ensureFactDetail() {
  let panel = $("#fact-detail");
  if (!panel) {
    panel = el("div", {
      id: "fact-detail",
      class: "fact-detail",
      role: "region",
      "aria-live": "polite",
      "aria-atomic": "true",
      hidden: true,
    });
    $("#facts").insertAdjacentElement("afterend", panel);
  }
  return panel;
}

function closeFactDetail({ restoreFocus = false } = {}) {
  const panel = $("#fact-detail");
  const activeButton = activeFactIndex >= 0 ? $(`#facts .fact__button[data-fact-index="${activeFactIndex}"]`) : null;
  if (panel) {
    panel.hidden = true;
    setChildren(panel);
    panel.removeAttribute("aria-label");
  }
  for (const button of $$("#facts .fact__button")) button.setAttribute("aria-expanded", "false");
  activeFactIndex = -1;
  if (restoreFocus && activeButton) activeButton.focus({ preventScroll: true });
}

function openFactDetail(index, button) {
  const fact = factItems[index];
  const panel = ensureFactDetail();
  if (!fact || !panel) return;
  setChildren(
    panel,
    el("p", { class: "fact-detail__title", text: fact.label }),
    el("p", { class: "fact-detail__text", text: fact.detail || fact.label }),
  );
  panel.setAttribute("aria-label", fact.label);
  panel.hidden = false;
  activeFactIndex = index;
  for (const candidate of $$("#facts .fact__button")) {
    candidate.setAttribute("aria-expanded", String(candidate === button));
  }
}

function handleFactDetailClick(event) {
  const button = event.target instanceof Element ? event.target.closest("#facts .fact__button") : null;
  if (!button) return;
  const index = Number(button.dataset.factIndex);
  if (!Number.isInteger(index)) return;
  if (activeFactIndex === index) return;
  openFactDetail(index, button);
}

function handleFactDetailOutside(event) {
  if (activeFactIndex < 0) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest("#facts .fact__button") || target?.closest("#fact-detail")) return;
  closeFactDetail();
}

function handleFactDetailKeydown(event) {
  if (event.key !== "Escape" || activeFactIndex < 0) return;
  event.preventDefault();
  closeFactDetail({ restoreFocus: true });
}

function renderFacts(content) {
  closeFactDetail();
  factItems = [];
  const items = Array.isArray(content.facts?.items) ? content.facts.items.filter((fact) => fact?.label) : [];
  if (!items.length) {
    setChildren($("#facts"));
    const panel = $("#fact-detail");
    if (panel) {
      panel.hidden = true;
      setChildren(panel);
    }
    $("#facts-band").hidden = true;
    return;
  }
  factItems = items;
  setChildren(
    $("#facts"),
    ...items.map((fact, index) => {
      const accessibleName = fact.detail ? `${fact.label}: ${fact.detail}` : fact.label;
      return el(
        "li",
        { class: "fact" },
        el(
          "button",
          {
            class: "fact__button",
            type: "button",
            "aria-label": accessibleName,
            "aria-expanded": "false",
            "aria-controls": "fact-detail",
            title: accessibleName,
            dataset: { factIndex: String(index) },
          },
          createFactIcon(fact.icon),
          el("span", { class: "fact__label", text: fact.label }),
        ),
      );
    }),
  );
  ensureFactDetail();
  $("#facts-band").hidden = false;
  const firstButton = $("#facts .fact__button");
  if (firstButton) openFactDetail(0, firstButton);
}

function syncHeroCover() {
  const hero = $(".hero");
  const cover = state.photos[0];
  const primaryUrl = cover ? resolvePhotoUrl(cover, state.config) : "";
  const legacyMobileUrl = cover?.mobileDemoUrl || "";
  // La portada principal es la referencia en todos los anchos. El antiguo
  // recorte vertical de la demo queda solo como respaldo si faltara.
  const coverUrl = primaryUrl || legacyMobileUrl;
  const heroImage = $("#hero-image");
  const placeholder = $("#hero-cover-missing");
  if (cover && coverUrl) {
    if (heroImage.getAttribute("src") !== coverUrl) heroImage.src = coverUrl;
    heroImage.alt = cover.title;
    heroImage.hidden = false;
    if (placeholder) placeholder.hidden = true;
    hero.dataset.cover = "ready";
  } else {
    heroImage.removeAttribute("src");
    heroImage.alt = "Fachada de la casa";
    heroImage.hidden = true;
    if (placeholder) placeholder.hidden = false;
    hero.dataset.cover = "missing";
  }
}

function renderHero(content) {
  syncHeroCover();
  $("#hero-title").textContent = content.hero.title;
  $("#hero-zone").textContent = content.hero.zone;
  const plateZone = $("#hero-plate-zone");
  if (plateZone) plateZone.textContent = content.hero.zone;
  const description = $("#hero-description");
  description.textContent = content.hero.description;
  description.hidden = !content.hero.description;

  const price = $("#hero-price");
  setChildren(price);
  if (content.hero.priceVisible && content.hero.priceAmount) {
    price.append(el("strong", { text: content.hero.priceAmount }));
    if (content.hero.pricePeriod) price.append(el("span", { text: ` · ${content.hero.pricePeriod}` }));
    if (content.hero.priceNote) price.append(el("span", { text: ` · ${content.hero.priceNote}` }));
    price.hidden = false;
  } else {
    price.hidden = true;
  }
}

function renderAbout(content) {
  $("#about-title").textContent = content.about.title;
  setChildren(
    $("#about-body"),
    ...toParagraphs(content.about.body).map((paragraph) => el("p", { text: paragraph })),
  );
}

function renderGallerySection(content) {
  $("#gallery-title").textContent = content.gallery.title;
  const intro = $("#gallery-intro");
  intro.textContent = content.gallery.intro;
  intro.hidden = !content.gallery.intro;

  const counts = new Map([["all", state.galleryPhotos.length]]);
  for (const category of state.categories) {
    counts.set(category.id, state.galleryPhotos.filter((photo) => photo.category === category.id).length);
  }
  const buttons = [
    el("button", { class: "filter", type: "button", dataset: { category: "all" }, "aria-pressed": "true" },
      "Todos",
      el("span", { class: "filter__count", text: String(counts.get("all")) }),
    ),
    ...state.categories.filter((category) => counts.get(category.id) > 0).map((category) =>
      el("button", { class: "filter", type: "button", dataset: { category: category.id }, "aria-pressed": "false" },
        category.label,
        el("span", { class: "filter__count", text: String(counts.get(category.id)) }),
      ),
    ),
  ];
  setChildren($("#gallery-filters"), ...buttons);
}

function photoCard(photo) {
  const url = resolvePhotoUrl(photo, state.config);
  const image = el("img", {
    class: "photo-card__image",
    src: url,
    alt: `${photo.title}. ${photo.description}`,
    loading: "lazy",
    decoding: "async",
    width: "900",
    height: "1200",
  });
  image.addEventListener("error", () => image.classList.add("is-broken"), { once: true });
  const media = el(
    "button",
    {
      class: "photo-card__media",
      type: "button",
      dataset: { photoId: photo.id },
      "aria-label": `Ampliar foto: ${photo.title}`,
    },
    image,
    el("span", { class: "photo-card__expand", "aria-hidden": "true" }, icon("expand", { size: 18 })),
  );
  return el(
    "li",
    { class: "photo-card" },
    media,
    el(
      "div",
      { class: "photo-card__copy" },
      el("p", { class: "photo-card__category", text: categoryLabel(photo.category, state.categories) }),
      el("h3", { class: "photo-card__title", text: photo.title }),
      el("p", { class: "photo-card__description", text: photo.description }),
    ),
  );
}

function renderGallery() {
  const filtered = state.category === "all" ? state.galleryPhotos : state.galleryPhotos.filter((photo) => photo.category === state.category);
  state.filtered = filtered;
  state.galleryIndex = 0;
  state.lightboxIndex = 0;

  const track = $("#gallery-track");
  const viewport = $("#gallery-viewport");
  const empty = $("#gallery-empty");
  setChildren(track, ...filtered.map(photoCard));

  for (const button of $$(".filter", $("#gallery-filters"))) {
    const category = button.dataset.category;
    const count = category === "all" ? state.galleryPhotos.length : state.galleryPhotos.filter((photo) => photo.category === category).length;
    button.setAttribute("aria-pressed", String(category === state.category));
    button.disabled = count === 0;
  }

  if (filtered.length === 0) {
    viewport.hidden = true;
    empty.hidden = false;
    const hasAny = state.galleryPhotos.length > 0;
    setChildren(
      empty,
      el("span", { class: "gallery-empty__icon" }, icon("image", { size: 28 })),
      el("h3", { text: hasAny ? "Todavía no hay fotos en esta sección." : "La galería se está preparando." }),
      el(
        "p",
        {
          text: hasAny
            ? "Probá con otro ambiente o volvé a ver todas las fotos de la casa."
            : "Muy pronto vas a poder recorrer cada rincón desde acá.",
        },
      ),
    );
    if (hasAny) {
      empty.append(
        el(
          "button",
          { class: "button button--outline button--sm", type: "button", dataset: { showAll: "true" } },
          "Ver todos los ambientes",
        ),
      );
    }
  } else {
    viewport.hidden = false;
    empty.hidden = true;
    setChildren(empty);
    viewport.scrollLeft = 0;
  }

  $("#gallery-status").textContent = filtered.length ? `1 / ${filtered.length}` : "0 fotos";
  window.requestAnimationFrame(updateGalleryControls);
}

function setGalleryFilter(category) {
  if (category !== "all" && !state.categories.some((item) => item.id === category)) return;
  state.category = category;
  renderGallery();
}

function updateGalleryControls() {
  const viewport = $("#gallery-viewport");
  const prev = $("#gallery-prev");
  const next = $("#gallery-next");
  const status = $("#gallery-status");
  const count = state.filtered.length;
  if (!count) {
    prev.disabled = true;
    next.disabled = true;
    if (status) status.textContent = "0 fotos";
    return;
  }
  const atStart = viewport.scrollLeft <= 2;
  const atEnd = viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 2;
  prev.disabled = atStart;
  next.disabled = atEnd;
  status.textContent = `${Math.min(count, state.galleryIndex + 1)} / ${count}`;
}

function onGalleryScroll() {
  if (scrollFrame) return;
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = 0;
    const viewport = $("#gallery-viewport");
    const cards = $$(".photo-card", $("#gallery-track"));
    if (!cards.length) return;
    const gap = Number.parseFloat(getComputedStyle($("#gallery-track")).columnGap) || 0;
    const step = cards[0].getBoundingClientRect().width + gap;
    const index = Math.max(0, Math.min(cards.length - 1, Math.round(viewport.scrollLeft / Math.max(step, 1))));
    state.galleryIndex = index;
    updateGalleryControls();
  });
}

function scrollGallery(direction) {
  const viewport = $("#gallery-viewport");
  const card = $(".photo-card", $("#gallery-track"));
  if (!card) return;
  const gap = Number.parseFloat(getComputedStyle($("#gallery-track")).columnGap) || 0;
  viewport.scrollBy({
    left: direction * (card.getBoundingClientRect().width + gap),
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  });
}

function renderModeIcons(mode) {
  const wrap = el("span", { class: "ac-row__modes", "aria-hidden": "true" });
  if (mode === "frio-calor" || mode === "frio") wrap.append(icon("snow", { size: 16 }));
  if (mode === "frio-calor" || mode === "calor") wrap.append(icon("sun", { size: 16 }));
  return wrap;
}

function renderEquipment(content) {
  $("#equipment-title").textContent = content.equipment.title;
  const intro = $("#equipment-intro");
  intro.textContent = content.equipment.intro;
  intro.hidden = !content.equipment.intro;
  const eq = content.equipment;
  const root = $("#equipment-content");
  setChildren(root);

  const structured = [];
  if (eq.airConditioners.length) {
    const total = eq.airConditioners.reduce((sum, item) => sum + item.frigorias, 0);
    const panel = el(
      "section",
      { class: "equip-panel", "aria-labelledby": "ac-title" },
      el(
        "header",
        { class: "equip-panel__head" },
        el("h3", { id: "ac-title", class: "equip-panel__title", text: "Aires acondicionados" }),
        el("p", {
          class: "equip-panel__summary",
          text: `${eq.airConditioners.length} ${eq.airConditioners.length === 1 ? "equipo" : "equipos"} · ${formatNumber(total)} frigorías`,
        }),
      ),
      el(
        "ul",
        { class: "ac-list" },
        ...eq.airConditioners.map((item) =>
          el(
            "li",
            { class: "ac-row" },
            el("span", { class: "ac-row__space", text: item.space }),
            el("span", { class: "ac-row__capacity", text: `${formatNumber(item.frigorias)} frigorías` }),
            el(
              "span",
              { class: "ac-row__mode" },
              renderModeIcons(item.mode),
              el("span", { text: modeLabel(item.mode) }),
            ),
          ),
        ),
      ),
    );
    structured.push(panel);
  }

  if (eq.bathrooms.length) {
    const panel = el(
      "section",
      { class: "equip-panel", "aria-labelledby": "baths-title" },
      el(
        "header",
        { class: "equip-panel__head" },
        el("h3", { id: "baths-title", class: "equip-panel__title", text: "Baños" }),
        el("p", {
          class: "equip-panel__summary",
          text: `${eq.bathrooms.length} ${eq.bathrooms.length === 1 ? "baño" : "baños"}`,
        }),
      ),
      el(
        "ul",
        { class: "bath-list" },
        ...eq.bathrooms.map((item) =>
          el(
            "li",
            { class: "bath-row" },
            el(
              "div",
              { class: "bath-row__head" },
              el("span", { class: "bath-row__name", text: item.name }),
              item.enSuite
                ? el("span", { class: "bath-row__suite" }, icon("check", { size: 14 }), "En suite")
                : null,
            ),
            el(
              "div",
              { class: "bath-row__meta" },
              el("span", {}, el("strong", { text: "Tipo de ducha" }), item.shower),
              el("span", {}, el("strong", { text: "Agua caliente" }), item.hotWater),
            ),
          ),
        ),
      ),
    );
    structured.push(panel);
  }

  if (structured.length) {
    root.append(
      el(
        "div",
        { class: `equipment__structured${structured.length === 1 ? " equipment__structured--single" : ""}` },
        ...structured,
      ),
    );
  }

  const groups = [
    ["heating", "Calefacción"],
    ["kitchen", "Cocina"],
    ["extras", "Extras"],
  ]
    .map(([key, label]) => ({ label, items: eq[key] }))
    .filter((group) => group.items.length > 0);

  if (groups.length) {
    root.append(
      el(
        "div",
        { class: "equipment__lists" },
        ...groups.map((group) =>
          el(
            "section",
            { class: "equip-list", "aria-label": group.label },
            el("h3", { class: "equip-list__title", text: group.label }),
            el(
              "ul",
              { class: "equip-list__items" },
              ...group.items.map((item) =>
                el(
                  "li",
                  { class: "equip-list__item" },
                  el("strong", { text: item.title }),
                  item.detail ? el("p", { text: item.detail }) : null,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

const DISTANCE_FORMATTER = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

function makeCoordinatePair(latValue, lngValue) {
  const lat = Number(latValue);
  const lng = Number(lngValue);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function parseCoordinatePair(value) {
  if (typeof value !== "string") return null;
  const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(value);
  return match ? makeCoordinatePair(match[1], match[2]) : null;
}

function extractMapCoordinates(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return null;
  const direct = parseCoordinatePair(text);
  if (direct) return direct;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  for (const key of ["destination", "q", "query", "ll", "center"]) {
    const pair = parseCoordinatePair(url.searchParams.get(key) || "");
    if (pair) return pair;
  }
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    // El texto original sigue sirviendo para buscar coordenadas en la URL.
  }
  const place = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(decoded);
  if (place) return makeCoordinatePair(place[1], place[2]);
  const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(decoded);
  return at ? makeCoordinatePair(at[1], at[2]) : null;
}

function straightLineMeters(origin, destination) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(destination.lat - origin.lat);
  const dLng = radians(destination.lng - origin.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(origin.lat)) * Math.cos(radians(destination.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatStraightLineDistance(meters) {
  if (!Number.isFinite(meters) || meters < 0) return "";
  if (meters < 1000) return `≈ ${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `≈ ${DISTANCE_FORMATTER.format(meters / 1000)} km`;
}

function houseMapCoordinates(location) {
  return (
    extractMapCoordinates(location.routeOrigin) ||
    extractMapCoordinates(location.mapEmbedUrl) ||
    extractMapCoordinates(location.mapLink)
  );
}

function googleDirectionsUrl(origin, destination) {
  const originValue = `${origin.lat},${origin.lng}`;
  const destinationValue = `${destination.lat},${destination.lng}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originValue)}&destination=${encodeURIComponent(destinationValue)}`;
}

function houseOriginRouteUrl(routeUrl, origin) {
  if (!routeUrl || !origin) return routeUrl;
  try {
    const url = new URL(routeUrl);
    if ((url.hostname === "www.google.com" || url.hostname === "google.com") && url.pathname.startsWith("/maps/dir")) {
      url.searchParams.set("origin", `${origin.lat},${origin.lng}`);
      return url.href;
    }
  } catch {
    // Si el enlace no se puede interpretar, se conserva exactamente como está.
  }
  return routeUrl;
}

function renderLocation(content) {
  $("#location-title").textContent = content.location.title;
  const intro = $("#location-intro");
  intro.textContent = content.location.intro;
  intro.hidden = !content.location.intro;

  const houseOrigin = houseMapCoordinates(content.location);
  let hasEstimatedDistance = false;
  let hasRouteReference = false;
  setChildren(
    $("#nearby-list"),
    ...content.location.nearby.map((place) => {
      const sourceRouteUrl = place.routeUrl && isAllowedMapLink(place.routeUrl) ? place.routeUrl : "";
      const destination = extractMapCoordinates(sourceRouteUrl);
      const distanceMeters = houseOrigin && destination ? straightLineMeters(houseOrigin, destination) : null;
      const routeUrl =
        houseOrigin && destination
          ? googleDirectionsUrl(houseOrigin, destination)
          : houseOriginRouteUrl(sourceRouteUrl, houseOrigin);
      if (distanceMeters !== null) hasEstimatedDistance = true;
      if (routeUrl) hasRouteReference = true;
      return el(
        "li",
        { class: "nearby__item" },
        el("span", { class: "nearby__icon", "aria-hidden": "true" }, icon("pin", { size: 17 })),
        el(
          "div",
          { class: "nearby__content" },
          el("span", { class: "nearby__name", text: place.name }),
          place.detail ? el("span", { class: "nearby__detail", text: place.detail }) : null,
          distanceMeters !== null
            ? el("span", {
                class: "nearby__distance",
                text: `${formatStraightLineDistance(distanceMeters)} en línea recta desde la casa`,
              })
            : null,
          routeUrl
            ? el(
                "a",
                {
                  class: "nearby__route",
                  href: routeUrl,
                  target: "_blank",
                  rel: "noopener noreferrer",
                },
                houseOrigin && destination ? "Abrir ruta en Maps" : "Abrir ubicación en Maps",
                icon("external", { size: 15 }),
              )
            : null,
        ),
      );
    }),
  );

  const nearbyNote = $("#nearby-note");
  if (nearbyNote) {
    const hasTimeReference = content.location.nearby.some((place) => place.detail);
    nearbyNote.hidden = !hasEstimatedDistance && !hasRouteReference && !hasTimeReference;
    nearbyNote.textContent = hasEstimatedDistance
      ? "Las distancias son estimadas en línea recta desde la casa; los tiempos son referencias orientativas. El recorrido y el tiempo exacto los calcula Google Maps."
      : "Los tiempos son referencias orientativas. La distancia exacta y el recorrido los calcula Google Maps.";
  }

  const link = $("#map-link");
  if (content.location.mapLink && isAllowedMapLink(content.location.mapLink)) {
    link.href = content.location.mapLink;
    link.hidden = false;
  } else {
    link.removeAttribute("href");
    link.hidden = true;
  }

  const map = $("#map-embed");
  setChildren(map);
  if (content.location.mapEmbedUrl && isAllowedMapEmbed(content.location.mapEmbedUrl)) {
    const frame = el("iframe", {
      title: "Mapa de ubicación de la casa",
      src: content.location.mapEmbedUrl,
      loading: "lazy",
      allowfullscreen: true,
      referrerpolicy: "no-referrer-when-downgrade",
    });
    map.append(frame);
  } else {
    map.append(
      el(
        "div",
        { class: "map-fallback" },
        el("span", { class: "map-fallback__icon" }, icon("pin", { size: 24 })),
        el("p", {
          text: link.hidden
            ? "El mapa se agrega desde el panel privado con un enlace de Google Maps."
            : "Abrí la ubicación exacta con el botón “Abrir en Google Maps”.",
        }),
      ),
    );
  }
}

function setupContactLinks(content) {
  const { contact } = content;
  const phone = contact.phone;
  const tel = telHref(phone);
  const wa = whatsAppHref(contact.whatsapp, contact.whatsappMessage);
  state.hasWhatsApp = Boolean(wa);
  // En producción se respeta cualquier número válido guardado por la dueña.
  state.whatsappIsExample = Boolean(wa) && state.isDemo;

  const phoneDisplay = $("#contact-phone-display");
  phoneDisplay.textContent = phone || (wa ? "Atención por WhatsApp" : "");
  phoneDisplay.hidden = !phone && !wa;
  $("#contact-unavailable").hidden = Boolean(phone || wa);

  const call = $("#contact-call");
  call.hidden = !tel;
  if (tel) call.href = tel;
  else call.removeAttribute("href");

  const copy = $("#contact-copy");
  copy.hidden = !phone;

  for (const cta of $$("[data-whatsapp-cta]")) {
    if (wa) {
      cta.hidden = false;
      cta.setAttribute("href", wa);
      cta.setAttribute("target", "_blank");
      cta.setAttribute("rel", "noopener noreferrer");
    } else {
      cta.hidden = true;
      cta.removeAttribute("href");
    }
  }
  syncFloatingVisibility();
}

function isWhatsAppBlocked() {
  if ($("#contenido").hidden || isFooterInView()) return true;
  const facts = $("#facts-band");
  if (!facts || facts.hidden) return false;
  const rect = facts.getBoundingClientRect();
  return rect.top < window.innerHeight && rect.bottom > window.innerHeight - 88;
}

function syncFloatingVisibility() {
  const floating = $("#whatsapp-float");
  if (!floating) return;
  if (!state.hasWhatsApp || isWhatsAppBlocked()) {
    window.clearTimeout(whatsappRevealTimer);
    whatsappRevealTimer = 0;
    floating.hidden = true;
    floating.classList.remove("is-visible");
    return;
  }
  floating.hidden = false;
  if (whatsappRevealReady) {
    floating.classList.add("is-visible");
    return;
  }
  if (whatsappRevealTimer) return;
  whatsappRevealTimer = window.setTimeout(() => {
    whatsappRevealTimer = 0;
    whatsappRevealReady = true;
    const current = $("#whatsapp-float");
    if (current && state.hasWhatsApp && !current.hidden && !isWhatsAppBlocked()) current.classList.add("is-visible");
  }, 2500);
}

function renderContact(content) {
  $("#contact-title").textContent = content.contact.title;
  const intro = $("#contact-intro");
  intro.textContent = content.contact.intro;
  intro.hidden = !content.contact.intro;
  setupContactLinks(content);
}

const availabilityMonthFormatter = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });

function isoDateToUtc(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (date.getUTCFullYear() !== Number(match[1]) || date.getUTCMonth() !== Number(match[2]) - 1 || date.getUTCDate() !== Number(match[3])) return null;
  return date;
}

function formatAvailabilityMonth(value) {
  const date = isoDateToUtc(`${String(value ?? "").slice(0, 7)}-01`);
  if (!date) return String(value ?? "");
  const label = availabilityMonthFormatter.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const availabilityDayLongFormatter = new Intl.DateTimeFormat("es-AR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const availabilityLongDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const AVAILABILITY_WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const availabilityCalendarState = { month: "", start: "", end: "", anchor: "", anchorActive: false, editingEndpoint: "" };

function availabilityTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function isoFromUtcDate(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function addIsoDays(value, days) {
  const date = isoDateToUtc(value);
  if (!date) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return isoFromUtcDate(date);
}

function shiftIsoMonth(value, delta) {
  const [year, month] = String(value).split("-").map(Number);
  return isoFromUtcDate(new Date(Date.UTC(year, month - 1 + delta, 1))).slice(0, 7);
}

function availabilityDayLabel(iso) {
  const date = isoDateToUtc(iso);
  return date ? availabilityDayLongFormatter.format(date) : String(iso ?? "");
}

function availabilityLongDateLabel(iso) {
  const date = isoDateToUtc(iso);
  return date ? availabilityLongDateFormatter.format(date) : String(iso ?? "");
}

function availabilityRangeForDate(ranges, iso) {
  for (const range of ranges) {
    if (range.start <= iso && iso <= range.end) return range;
  }
  return null;
}

function clearAvailabilityCalendarSelection() {
  availabilityCalendarState.start = "";
  availabilityCalendarState.end = "";
  availabilityCalendarState.anchor = "";
  availabilityCalendarState.anchorActive = false;
  availabilityCalendarState.editingEndpoint = "";
}

function resetAvailabilityCalendarState() {
  availabilityCalendarState.month = availabilityTodayIso().slice(0, 7);
  clearAvailabilityCalendarSelection();
}

function availabilitySelectedRange() {
  const { start, end, anchorActive, editingEndpoint } = availabilityCalendarState;
  if (!start || !end || anchorActive || editingEndpoint) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}

function availabilityDisplayedRange() {
  const { start, end } = availabilityCalendarState;
  if (!start || !end) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}

function availabilityNights(start, end) {
  const from = isoDateToUtc(start);
  const to = isoDateToUtc(end);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

function availabilityRangeIsSelectable(start, end) {
  if (!start || !end || start > end) return false;
  const today = availabilityTodayIso();
  const ranges = Array.isArray(state.content?.availability?.ranges) ? state.content.availability.ranges : [];
  for (let iso = start; iso <= end; iso = addIsoDays(iso, 1)) {
    if (iso < today) return false;
    const range = availabilityRangeForDate(ranges, iso);
    const status = range?.status === "occupied" ? "booked" : range?.status;
    if (status !== "available") return false;
  }
  return true;
}

function availabilityCalendarDayState(ranges, iso, today) {
  const range = availabilityRangeForDate(ranges, iso);
  const status = range?.status === "occupied" ? "booked" : range?.status || "";
  if (iso < today) return { status: "past", label: "fecha pasada" };
  if (status === "available") return { status: "available", label: "disponible" };
  if (status === "pending") return { status: "pending", label: "no disponible: pendiente" };
  if (status === "booked") return { status: "booked", label: "no disponible: ocupado" };
  return { status: "none", label: "sin disponibilidad informada" };
}

function renderAvailabilityCalendar({ focusIso = "", focusNav = "" } = {}) {
  const block = document.querySelector("[data-availability-calendar]");
  const availability = state.content?.availability;
  if (!block || !availability || availability.enabled !== true || availability.published !== true) return;
  const ranges = Array.isArray(availability.ranges) ? availability.ranges : [];
  const today = availabilityTodayIso();
  if (!/^\d{4}-\d{2}$/.test(availabilityCalendarState.month)) availabilityCalendarState.month = today.slice(0, 7);
  const month = availabilityCalendarState.month;
  const [year, monthNumber] = month.split("-").map(Number);
  const firstWeekday = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const cells = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(`${month}-${String(day).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  const selecting = availabilityCalendarState.anchorActive;
  const editingEndpoint = availabilityCalendarState.editingEndpoint;
  const selected = availabilityDisplayedRange();
  block.dataset.selectionState = editingEndpoint
    ? `editing-${editingEndpoint}`
    : selecting
      ? "picking"
      : availabilitySelectedRange()
        ? "complete"
        : "idle";

  function dayCell(iso) {
    if (!iso) return el("td", { class: "availability-calendar__blank" });
    const day = availabilityCalendarDayState(ranges, iso, today);
    const isSelectable = day.status === "available";
    const isSelected = Boolean(selected && selected.start <= iso && iso <= selected.end);
    const isToday = iso === today;
    const editingThis = Boolean(
      isSelected &&
      ((editingEndpoint === "start" && iso === selected.start) || (editingEndpoint === "end" && iso === selected.end)),
    );
    const classes = [
      "availability-calendar__day",
      `availability-calendar__day--${day.status}`,
      isSelected ? "is-selected" : "",
      isSelected && iso === selected.start ? "is-start" : "",
      isSelected && iso === selected.end ? "is-end" : "",
      editingThis ? "is-editing" : "",
      isToday ? "is-today" : "",
    ];
    const stateLabel = isToday ? `hoy, ${day.label}` : day.label;
    const selectionRole = !isSelected
      ? ""
      : selected.start === selected.end
        ? ", seleccionado"
        : iso === selected.start
          ? ", inicio del rango"
          : iso === selected.end
            ? ", fin del rango"
            : ", dentro del rango";
    return el(
      "td",
      {},
      el(
        "button",
        {
          type: "button",
          class: classes,
          "aria-label": `${availabilityDayLabel(iso)}. ${stateLabel}${selectionRole}`,
          "aria-pressed": String(isSelected),
          "aria-disabled": isSelectable ? null : "true",
          "aria-current": isToday ? "date" : null,
          tabindex: isSelectable ? "0" : "-1",
          dataset: { availabilityDay: iso },
        },
        String(Number(iso.slice(8, 10))),
      ),
    );
  }

  let summary = "Elegí una fecha de entrada y otra de salida para consultar.";
  let rangeLabel = "";
  let nights = 0;
  if (editingEndpoint) {
    const fixed = editingEndpoint === "start" ? selected?.end : selected?.start;
    summary = editingEndpoint === "start"
      ? `Ajustando entrada: elegí una fecha anterior al ${availabilityLongDateLabel(fixed)}. Se conserva el rango actual.`
      : `Ajustando salida: elegí una fecha posterior al ${availabilityLongDateLabel(fixed)}. Se conserva el rango actual.`;
  } else if (selecting) {
    summary = `Entrada: ${availabilityLongDateLabel(availabilityCalendarState.start)}. Ahora elegí la fecha de salida.`;
  } else {
    const range = availabilitySelectedRange();
    if (range) {
      nights = availabilityNights(range.start, range.end);
      rangeLabel = `Del ${availabilityLongDateLabel(range.start)} al ${availabilityLongDateLabel(range.end)}`;
      summary = `${rangeLabel} · ${nights} ${nights === 1 ? "noche" : "noches"}`;
    }
  }

  let cta = null;
  if (nights > 0) {
    const range = availabilitySelectedRange();
    const message = `Hola, quisiera consultar disponibilidad para la casa del ${availabilityLongDateLabel(range.start)} al ${availabilityLongDateLabel(range.end)} (${nights} ${nights === 1 ? "noche" : "noches"}).`;
    const href = whatsAppHref(state.content.contact?.whatsapp, message);
    if (href) {
      cta = el(
        "a",
        { class: "button button--accent availability__cta", href, target: "_blank", rel: "noopener noreferrer" },
        "Consultar por WhatsApp",
      );
    }
  }

  setChildren(
    block,
    el("h3", { class: "availability__subtitle", text: "Elegí tus fechas" }),
    el("p", {
      class: "availability__calendar-instruction",
      text: "Tocá una fecha de entrada y otra de salida; después podés ampliar o ajustar un extremo.",
    }),
    el(
      "div",
      { class: "availability-calendar__top" },
      el(
        "div",
        { class: "availability-calendar__nav", "aria-label": "Navegación por mes" },
        el(
          "button",
          {
            type: "button",
            class: "availability-calendar__nav-button",
            "aria-label": "Mes anterior",
            dataset: { availabilityNav: "-1" },
          },
          icon("chevronLeft", { size: 18 }),
        ),
        el("h4", { class: "availability-calendar__month", "aria-live": "polite", text: formatAvailabilityMonth(month) }),
        el(
          "button",
          {
            type: "button",
            class: "availability-calendar__nav-button",
            "aria-label": "Mes siguiente",
            dataset: { availabilityNav: "1" },
          },
          icon("chevronRight", { size: 18 }),
        ),
      ),
      el(
        "ul",
        { class: "availability-calendar__legend", "aria-label": "Referencias de disponibilidad" },
        el(
          "li",
          {},
          el("span", { class: "availability-calendar__dot availability-calendar__dot--available", "aria-hidden": "true" }),
          el("span", { text: "Disponible" }),
        ),
        el(
          "li",
          {},
          el("span", { class: "availability-calendar__dot availability-calendar__dot--blocked", "aria-hidden": "true" }),
          el("span", { text: "No disponible (pendiente u ocupado)" }),
        ),
        el(
          "li",
          {},
          el("span", { class: "availability-calendar__dot availability-calendar__dot--none", "aria-hidden": "true" }),
          el("span", { text: "Sin disponibilidad informada" }),
        ),
      ),
    ),
    el(
      "div",
      { class: "availability-calendar__table-wrap" },
      el(
        "table",
        { class: "availability-calendar__table", "aria-label": `Calendario de ${formatAvailabilityMonth(month)}` },
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            ...AVAILABILITY_WEEKDAYS.map((weekday) =>
              el("th", { scope: "col", class: "availability-calendar__weekday", text: weekday }),
            ),
          ),
        ),
        el("tbody", {}, ...weeks.map((week) => el("tr", {}, ...week.map(dayCell)))),
      ),
    ),
    el(
      "div",
      { class: "availability__selection-row" },
      el("p", { class: "availability__selection", role: "status", "aria-live": "polite", text: summary }),
      selected || selecting
        ? el(
            "button",
            {
              type: "button",
              class: "availability__clear-button",
              dataset: { availabilityDeselect: "true" },
            },
            "Limpiar selección",
          )
        : null,
    ),
    cta,
    el("p", {
      class: "availability__calendar-hint",
      text: "Los días en gris no se pueden elegir. El recorrido y el tiempo exacto los confirma la anfitriona por WhatsApp.",
    }),
  );

  const focusTarget = focusIso
    ? block.querySelector(`[data-availability-day="${focusIso}"]`)
    : focusNav
      ? block.querySelector(`[data-availability-nav="${focusNav}"]`)
      : null;
  if (focusTarget) focusWithoutScroll(focusTarget);
}

function selectAvailabilityCalendarDay(iso) {
  const calendar = availabilityCalendarState;
  if (!iso) return;

  if (calendar.editingEndpoint) {
    const editingStart = calendar.editingEndpoint === "start";
    if (editingStart ? iso >= calendar.end : iso <= calendar.start) {
      announce(
        editingStart
          ? "La entrada debe ser anterior a la salida. Se conserva el rango actual."
          : "La salida debe ser posterior a la entrada. Se conserva el rango actual.",
        { tone: "error" },
      );
      renderAvailabilityCalendar({ focusIso: iso });
      return;
    }
    const start = editingStart ? iso : calendar.start;
    const end = editingStart ? calendar.end : iso;
    if (!availabilityRangeIsSelectable(start, end)) {
      announce("Ese rango incluye fechas no disponibles. Se conserva el rango actual; elegí otra fecha.", { tone: "error" });
      renderAvailabilityCalendar({ focusIso: iso });
      return;
    }
    calendar.start = start;
    calendar.end = end;
    calendar.anchor = "";
    calendar.anchorActive = false;
    calendar.editingEndpoint = "";
    renderAvailabilityCalendar({ focusIso: iso });
    return;
  }

  if (calendar.anchorActive) {
    if (iso === calendar.anchor) return;
    const start = calendar.anchor <= iso ? calendar.anchor : iso;
    const end = calendar.anchor <= iso ? iso : calendar.anchor;
    if (!availabilityRangeIsSelectable(start, end)) {
      announce("Ese rango incluye fechas no disponibles. Se conserva la primera fecha; elegí otro extremo.", { tone: "error" });
      renderAvailabilityCalendar({ focusIso: iso });
      return;
    }
    calendar.start = start;
    calendar.end = end;
    calendar.anchorActive = false;
    calendar.editingEndpoint = "";
    renderAvailabilityCalendar({ focusIso: iso });
    return;
  }

  if (calendar.start && calendar.end) {
    if (iso === calendar.start) {
      calendar.editingEndpoint = "start";
      calendar.anchor = "";
      renderAvailabilityCalendar({ focusIso: iso });
      return;
    }
    if (iso === calendar.end) {
      calendar.editingEndpoint = "end";
      calendar.anchor = "";
      renderAvailabilityCalendar({ focusIso: iso });
      return;
    }
    if (iso < calendar.start) {
      if (!availabilityRangeIsSelectable(iso, calendar.end)) {
        announce("Ese rango incluye fechas no disponibles. Se conserva el rango actual; elegí otra fecha.", { tone: "error" });
        renderAvailabilityCalendar({ focusIso: iso });
        return;
      }
      calendar.start = iso;
      calendar.anchor = "";
      calendar.anchorActive = false;
      calendar.editingEndpoint = "";
      renderAvailabilityCalendar({ focusIso: iso });
      return;
    }
    if (iso > calendar.end) {
      if (!availabilityRangeIsSelectable(calendar.start, iso)) {
        announce("Ese rango incluye fechas no disponibles. Se conserva el rango actual; elegí otra fecha.", { tone: "error" });
        renderAvailabilityCalendar({ focusIso: iso });
        return;
      }
      calendar.end = iso;
      calendar.anchor = "";
      calendar.anchorActive = false;
      calendar.editingEndpoint = "";
      renderAvailabilityCalendar({ focusIso: iso });
      return;
    }
    announce("Ese día ya está dentro del rango seleccionado. Tocá un extremo para ajustarlo o una fecha fuera para ampliarlo.");
    return;
  }

  calendar.anchor = iso;
  calendar.start = iso;
  calendar.end = iso;
  calendar.anchorActive = true;
  calendar.editingEndpoint = "";
  renderAvailabilityCalendar({ focusIso: iso });
}

function handleAvailabilityCalendarClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const nav = target.closest("[data-availability-nav]");
  if (nav) {
    const direction = Number(nav.dataset.availabilityNav);
    if (![1, -1].includes(direction)) return;
    availabilityCalendarState.month = shiftIsoMonth(availabilityCalendarState.month || availabilityTodayIso().slice(0, 7), direction);
    clearAvailabilityCalendarSelection();
    renderAvailabilityCalendar({ focusNav: String(direction) });
    return;
  }
  if (target.closest("[data-availability-deselect]")) {
    const focusIso = availabilityCalendarState.start;
    clearAvailabilityCalendarSelection();
    renderAvailabilityCalendar({ focusIso });
    announce("Selección de fechas limpia.");
    return;
  }
  const button = target.closest("[data-availability-day]");
  if (!button || button.getAttribute("aria-disabled") === "true") return;
  selectAvailabilityCalendarDay(button.dataset.availabilityDay);
}

function handleAvailabilityCalendarKeydown(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  if (event.key === "Escape" && target.closest("[data-availability-calendar]")) {
    if (!availabilityCalendarState.start && !availabilityCalendarState.end) return;
    event.preventDefault();
    const day = target.closest("[data-availability-day]");
    const focusIso = day?.dataset.availabilityDay || availabilityCalendarState.start;
    clearAvailabilityCalendarSelection();
    renderAvailabilityCalendar({ focusIso });
    announce("Selección de fechas limpia.");
    return;
  }
  const day = target.closest("[data-availability-day]");
  if (!day) return;
  const shifts = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const shift = shifts[event.key];
  if (!shift) return;
  const next = addIsoDays(day.dataset.availabilityDay, shift);
  if (!next) return;
  event.preventDefault();
  if (next.slice(0, 7) !== availabilityCalendarState.month) {
    availabilityCalendarState.month = next.slice(0, 7);
    clearAvailabilityCalendarSelection();
  }
  renderAvailabilityCalendar({ focusIso: next });
}

function renderAvailability(content) {
  const section = $("#disponibilidad");
  const root = $("#availability-content");
  if (!section || !root) return;
  const availability = content.availability;
  if (availability?.enabled !== true) {
    section.hidden = true;
    setChildren(root);
    return;
  }
  const prices = Array.isArray(availability.prices) ? availability.prices : [];
  const published = availability?.published === true;
  const blocks = [];

  if (prices.length) {
    blocks.push(
      el(
        "div",
        { class: "availability__block" },
        el("h3", { class: "availability__subtitle", text: "Precios de referencia" }),
        el(
          "div",
          { class: "price-list" },
          ...prices.map((price) =>
            el(
              "div",
              { class: "price-row" },
              el("p", { class: "price-row__period", text: price.period }),
              el("p", { class: "price-row__amount", text: price.amount }),
              price.note ? el("p", { class: "price-row__note", text: price.note }) : null,
            ),
          ),
        ),
      ),
    );
  }

  if (published) {
    resetAvailabilityCalendarState();
    blocks.push(
      el("div", {
        class: "availability__block availability__calendar-block",
        "data-availability-calendar": "true",
      }),
    );
  }

  if (!blocks.length) {
    section.hidden = true;
    setChildren(root);
    return;
  }
  section.hidden = false;
  setChildren(root, ...blocks);
  if (published) renderAvailabilityCalendar();
}

function renderVideos(content) {
  const section = $("#videos");
  const grid = $("#videos-grid");
  if (!section || !grid) return;
  const videos = Array.isArray(content.videos) ? content.videos : [];
  section.hidden = videos.length === 0;
  if (!videos.length) {
    setChildren(grid);
    return;
  }
  setChildren(
    grid,
    ...videos
      .map((video) => {
        const watchUrl = youtubeWatchUrl(video.youtubeId);
        if (!watchUrl) return null;
        const title = video.title || "Video de la casa";
        const thumbnail = el("img", {
          class: "video-card__image",
          src: `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg`,
          alt: "",
          loading: "lazy",
          decoding: "async",
          width: "480",
          height: "360",
          referrerpolicy: "no-referrer",
        });
        thumbnail.addEventListener("error", () => thumbnail.classList.add("is-broken"), { once: true });
        return el(
          "article",
          { class: "video-card" },
          el(
            "button",
            { class: "video-card__preview", type: "button", dataset: { videoId: video.youtubeId }, "aria-label": `Reproducir video: ${title}` },
            thumbnail,
            el("span", { class: "video-card__play", "aria-hidden": "true", text: "▶" }),
          ),
          el(
            "div",
            { class: "video-card__copy" },
            el("h3", { class: "video-card__title", text: title }),
            el("a", { class: "video-card__link", href: watchUrl, target: "_blank", rel: "noopener noreferrer", text: "Ver en YouTube" }),
          ),
        );
      })
      .filter(Boolean),
  );
}

function reviewCard(review) {
  const stars = `${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)}`;
  const photoUrls = Array.isArray(review.photo_urls) ? review.photo_urls : [];
  return el(
    "article",
    { class: "review-card" },
    el(
      "div",
      { class: "review-card__head" },
      el("h3", { class: "review-card__name", text: review.name }),
      el(
        "p",
        { class: "review-card__stars" },
        el("span", { class: "visually-hidden", text: `Calificación: ${review.rating} de 5` }),
        el("span", { "aria-hidden": "true", text: stars }),
      ),
    ),
    el("p", { class: "review-card__comment", text: review.comment }),
    photoUrls.length
      ? el(
          "div",
          { class: "review-card__photos" },
          ...photoUrls.map((url, index) =>
            el(
              "button",
              {
                class: "review-card__photo",
                type: "button",
                dataset: { reviewId: review.id, reviewPhotoIndex: String(index) },
                "aria-label": `Ampliar foto ${index + 1} de la reseña de ${review.name}`,
              },
              el("img", {
                src: url,
                alt: "",
                loading: "lazy",
                decoding: "async",
                width: "320",
                height: "320",
              }),
            ),
          ),
        )
      : null,
  );
}

function setReviewPhotosError(message) {
  const node = $("#review-photos-error");
  if (!node) return;
  node.hidden = !message;
  node.textContent = message || "";
}

function renderReviewPhotos() {
  const list = $("#review-photos-preview");
  const status = $("#review-photos-status");
  const picker = $("#review-photos-picker");
  const input = $("#review-photos");
  const pickerText = $("#review-photos-picker-text");
  if (!list) return;
  setChildren(
    list,
    ...state.reviewPhotos.map((photo, index) =>
      el(
        "li",
        { class: "review-photos__item" },
        el("img", {
          class: "review-photos__image",
          src: photo.url,
          alt: `Foto ${index + 1} lista para enviar`,
          width: "96",
          height: "96",
          decoding: "sync",
        }),
        el(
          "button",
          {
            class: "review-photos__remove",
            type: "button",
            title: "Quitar foto",
            "aria-label": `Quitar foto ${index + 1}`,
            dataset: { reviewPhotoRemove: String(index) },
          },
          icon("close", { size: 16 }),
        ),
      ),
    ),
  );
  const enabled = state.content?.reviews?.enabled === true && state.content?.reviews?.photosEnabled === true;
  const full = state.reviewPhotos.length >= REVIEW_PHOTO_LIMITS.maxFiles;
  const busy = state.reviewPhotosBusy || state.reviewSubmitting;
  const field = $("#review-photos-field");
  if (field) field.hidden = !enabled;
  if (input) input.disabled = !enabled || busy || full;
  if (picker) {
    picker.classList.toggle("is-disabled", !enabled || busy || full);
    picker.setAttribute("aria-disabled", String(!enabled || busy || full));
  }
  if (pickerText) {
    pickerText.textContent = full ? "Máximo 3 fotos" : state.reviewPhotos.length ? "Agregar otra foto" : "Agregar fotos";
  }
  if (status) {
    const message = state.reviewPhotosBusy
      ? "Procesando fotos…"
      : state.reviewPhotos.length
        ? `${state.reviewPhotos.length} de ${REVIEW_PHOTO_LIMITS.maxFiles} ${state.reviewPhotos.length === 1 ? "foto lista" : "fotos listas"} para enviar.`
        : "";
    status.hidden = !message;
    status.textContent = message;
  }
}

function resetReviewPhotos() {
  for (const photo of state.reviewPhotos) {
    if (photo?.url) URL.revokeObjectURL(photo.url);
  }
  state.reviewPhotos = [];
  state.reviewPhotosBusy = false;
  setReviewPhotosError("");
  renderReviewPhotos();
}

async function handleReviewPhotoSelection(event) {
  const input = event.currentTarget;
  const files = Array.from(input.files ?? []);
  input.value = "";
  if (!(state.content?.reviews?.enabled === true && state.content?.reviews?.photosEnabled === true)) return;
  if (state.reviewPhotosBusy || state.reviewSubmitting || !files.length) return;
  setReviewPhotosError("");
  const remaining = Math.max(0, REVIEW_PHOTO_LIMITS.maxFiles - state.reviewPhotos.length);
  if (remaining === 0) {
    setReviewPhotosError("Ya tenés 3 fotos. Quitá una para agregar otra.");
    renderReviewPhotos();
    return;
  }
  const selected = files.slice(0, remaining);
  const skipped = files.length - selected.length;
  state.reviewPhotosBusy = true;
  renderReviewPhotos();
  const problems = [];
  try {
    for (const file of selected) {
      if (!(state.content?.reviews?.photosEnabled === true)) break;
      let prepared;
      try {
        prepared = await prepareReviewPhoto(file);
      } catch {
        prepared = { ok: false, code: "optimize" };
      }
      if (!prepared.ok) {
        problems.push(`${file.name || "La foto"}: ${describeReviewPhotoError(prepared.code)}`);
        continue;
      }
      const url = URL.createObjectURL(prepared.blob);
      state.reviewPhotos.push({
        id: `review-photo-${reviewPhotoSequence += 1}`,
        name: file.name || "foto",
        url,
        ...prepared,
      });
      if (state.reviewPhotos.length >= REVIEW_PHOTO_LIMITS.maxFiles) break;
    }
  } finally {
    state.reviewPhotosBusy = false;
    renderReviewPhotos();
  }
  let message = problems.length
    ? problems.length === 1
      ? problems[0]
      : `${problems[0]} (${problems.length - 1} archivo(s) más con problemas).`
    : "";
  if (skipped > 0) {
    const suffix = `Solo podés agregar hasta ${REVIEW_PHOTO_LIMITS.maxFiles} fotos; se omitieron ${skipped}.`;
    message = message ? `${message} ${suffix}` : suffix;
  }
  setReviewPhotosError(message);
}

function removeSelectedReviewPhoto(index) {
  if (state.reviewPhotosBusy || state.reviewSubmitting) return;
  const photo = state.reviewPhotos[index];
  if (!photo) return;
  state.reviewPhotos.splice(index, 1);
  if (photo.url) URL.revokeObjectURL(photo.url);
  setReviewPhotosError("");
  renderReviewPhotos();
  const input = $("#review-photos");
  if (input) focusWithoutScroll(input);
}

function reviewPhotoUrlMap(items) {
  const map = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const path = typeof item?.path === "string" ? item.path : "";
    const url = safeReviewPhotoSignedUrl(item?.signedUrl ?? item?.signedURL, state.config.supabaseUrl);
    if (path && url) map.set(path, url);
  }
  return map;
}

async function attachLandingReviewPhotoUrls(rows) {
  const paths = [...new Set(rows.flatMap((row) => row.photo_paths ?? []))];
  if (!paths.length || state.config.demo) {
    return rows.map((row) => ({ ...row, photo_urls: [] }));
  }
  try {
    const { data, error } = await state.publicClient.storage
      .from(REVIEW_PHOTOS_BUCKET)
      .createSignedUrls(paths, REVIEW_PHOTO_URL_TTL_SECONDS);
    if (error) throw error;
    const map = reviewPhotoUrlMap(data);
    return rows.map((row) => ({
      ...row,
      photo_urls: (row.photo_paths ?? []).map((path) => map.get(path)).filter(Boolean),
    }));
  } catch {
    return rows.map((row) => ({ ...row, photo_urls: [] }));
  }
}

async function uploadReviewPhotos(photos) {
  if (!photos.length) return [];
  if (photos.length > REVIEW_PHOTO_LIMITS.maxFiles) throw new Error("review_photo_limit");
  if (!globalThis.crypto || typeof globalThis.crypto.randomUUID !== "function") throw new Error("uuid");
  const submissionId = globalThis.crypto.randomUUID();
  const uploaded = [];
  try {
    for (const photo of photos) {
      const path = `${submissionId}/${globalThis.crypto.randomUUID()}.${photo.ext}`;
      const { error } = await state.publicClient.storage.from(REVIEW_PHOTOS_BUCKET).upload(path, photo.blob, {
        contentType: photo.mime,
        cacheControl: "3600",
        upsert: false,
      });
      if (error) throw error;
      uploaded.push(path);
    }
    return uploaded;
  } catch (error) {
    if (uploaded.length) {
      try {
        await state.publicClient.storage.from(REVIEW_PHOTOS_BUCKET).remove(uploaded);
      } catch {
        // Las políticas solo permiten borrar a la dueña; los archivos privados quedan para limpieza.
      }
    }
    throw error;
  }
}

function isMissingReviewRpcError(error) {
  const code = String(error?.code ?? "");
  const message = String(error?.message ?? "").toLowerCase();
  return code === "PGRST202" || /could not find the function|function .*submit_public_review.* does not exist/.test(message);
}

function resetReviewForm() {
  const form = $("#review-form");
  if (form) form.reset();
  resetReviewPhotos();
  for (const id of ["#review-name", "#review-rating", "#review-comment"]) {
    const field = $(id);
    if (field) field.removeAttribute("aria-invalid");
  }
  const message = $("#review-form-message");
  if (message) {
    message.hidden = true;
    message.textContent = "";
    message.removeAttribute("data-tone");
  }
}

function setReviewFormMessage(message, tone = "error") {
  const node = $("#review-form-message");
  if (!node) return;
  node.hidden = !message;
  node.textContent = message || "";
  if (message) node.dataset.tone = tone;
  else node.removeAttribute("data-tone");
}

function setReviewFormBusy(busy) {
  const button = $("#review-submit");
  if (!button) return;
  button.disabled = busy;
  button.textContent = busy ? "Enviando…" : "Enviar reseña";
  button.setAttribute("aria-busy", String(busy));
  renderReviewPhotos();
}

function renderReviewsState() {
  const list = $("#reviews-list");
  const status = $("#reviews-status");
  const card = $("#review-form-card");
  if (!list) return;
  if (state.reviewsLoading) {
    setChildren(list);
    if (status) {
      status.hidden = false;
      status.textContent = "Cargando reseñas…";
    }
    if (card) card.hidden = false;
    return;
  }
  if (state.reviewsError) {
    setChildren(list);
    if (status) {
      status.hidden = false;
      status.textContent = "No pudimos cargar las reseñas en este momento.";
    }
    if (card) card.hidden = true;
    return;
  }
  if (card) card.hidden = false;
  if (!state.reviews.length) {
    setChildren(list);
    if (status) {
      status.hidden = false;
      status.textContent = "Todavía no hay reseñas publicadas.";
    }
    return;
  }
  if (status) status.hidden = true;
  setChildren(list, ...state.reviews.map(reviewCard));
}

function prepareReviewsSection(content) {
  const section = $("#resenas");
  if (!section) return;
  state.reviews = [];
  state.reviewsLoading = false;
  state.reviewsError = false;
  state.reviewSubmitting = false;
  const enabled = content.reviews?.enabled === true;
  section.hidden = !enabled;
  if (!enabled) {
    resetReviewForm();
    setChildren($("#reviews-list"));
    const status = $("#reviews-status");
    if (status) status.hidden = true;
    const card = $("#review-form-card");
    if (card) card.hidden = true;
    return;
  }
  if (!state.publicClient && !state.config.demo) {
    try {
      state.publicClient = createReader(state.config);
    } catch {
      state.publicClient = null;
    }
  }
  resetReviewForm();
  state.reviewReadyAt = performance.now();
  renderReviewsState();
}

async function loadLandingReviews() {
  if (!state.content?.reviews?.enabled || state.reviewsLoading) return;
  state.reviewsLoading = true;
  state.reviewsError = false;
  renderReviewsState();
  try {
    let rows = [];
    if (!state.config.demo) {
      if (!state.publicClient) state.publicClient = createReader(state.config);
      const { data, error } = await state.publicClient
        .from("reviews")
        .select("id,name,rating,comment,status,created_at,photo_paths")
        .eq("status", "approved")
        .order("created_at", { ascending: false });
      if (error) throw error;
      rows = (data ?? []).map((row) => normalizeReviewRow(row)).filter((row) => row && row.status === "approved");
      rows = await attachLandingReviewPhotoUrls(rows);
    }
    state.reviews = rows;
    state.reviewsError = false;
  } catch {
    state.reviews = [];
    state.reviewsError = true;
  } finally {
    state.reviewsLoading = false;
    state.reviewReadyAt = performance.now();
    renderReviewsState();
  }
}

async function handleReviewSubmit(event) {
  event.preventDefault();
  if (state.reviewSubmitting || !state.content?.reviews?.enabled) return;
  setReviewFormMessage("");
  if (state.reviewPhotosBusy) {
    setReviewFormMessage("Estamos procesando las fotos. Esperá un momento y volvé a intentar.");
    return;
  }
  const honeypot = $("#review-website");
  if (honeypot?.value.trim()) return;
  if (performance.now() - state.reviewReadyAt < REVIEW_MIN_FILL_MS) {
    setReviewFormMessage("Esperá un momento y volvé a intentar.");
    return;
  }
  try {
    const last = Number(window.localStorage.getItem(REVIEW_STORAGE_KEY) || 0);
    if (Number.isFinite(last) && Date.now() - last < REVIEW_COOLDOWN_MS) {
      setReviewFormMessage("Ya enviaste una reseña hace poco. Si necesitás cambiarla, escribinos por WhatsApp.");
      return;
    }
  } catch {
    // Sin almacenamiento local: el gate de tiempo y el honeypot siguen activos.
  }
  const result = normalizeReviewInput({
    name: $("#review-name").value,
    rating: Number($("#review-rating").value),
    comment: $("#review-comment").value,
  });
  for (const id of ["#review-name", "#review-rating", "#review-comment"]) {
    const field = $(id);
    if (field) field.removeAttribute("aria-invalid");
  }
  if (!result.ok) {
    const first = result.errors[0];
    const target = first?.field === "rating" ? $("#review-rating") : first?.field === "comment" ? $("#review-comment") : $("#review-name");
    if (target) {
      target.setAttribute("aria-invalid", "true");
      focusWithoutScroll(target);
    }
    setReviewFormMessage(first?.message ?? "Revisá los datos de la reseña.");
    return;
  }
  const photosForSubmit = state.content?.reviews?.photosEnabled === true ? state.reviewPhotos.slice() : [];
  state.reviewSubmitting = true;
  setReviewFormBusy(true);
  let uploadedPaths = [];
  try {
    if (state.config.demo) {
      await wait(260);
    } else {
      if (!state.publicClient) state.publicClient = createReader(state.config);
      uploadedPaths = await uploadReviewPhotos(photosForSubmit);
      const { error: rpcError } = await state.publicClient.rpc("submit_public_review", {
        p_name: result.review.name,
        p_rating: result.review.rating,
        p_comment: result.review.comment,
        p_photo_paths: uploadedPaths,
      });
      if (rpcError) {
        if (!isMissingReviewRpcError(rpcError)) throw rpcError;
        // Compatibilidad mientras no se aplicó la migración 0005.
        const payload = {
          name: result.review.name,
          rating: result.review.rating,
          comment: result.review.comment,
        };
        if (uploadedPaths.length) payload.photo_paths = uploadedPaths;
        const { error: insertError } = await state.publicClient.from("reviews").insert(payload, { defaultToNull: false });
        if (insertError) throw insertError;
      }
    }
    try {
      window.localStorage.setItem(REVIEW_STORAGE_KEY, String(Date.now()));
    } catch {
      // El envío ya fue aceptado aunque el navegador no permita almacenar la marca.
    }
    resetReviewForm();
    state.reviewReadyAt = performance.now();
    setReviewFormMessage("Gracias. Tu reseña quedó pendiente de aprobación.", "success");
  } catch {
    if (!state.config.demo && uploadedPaths.length) {
      try {
        await state.publicClient.storage.from(REVIEW_PHOTOS_BUCKET).remove(uploadedPaths);
      } catch {
        // La limpieza anónima puede estar bloqueada por RLS; los archivos quedan privados.
      }
    }
    setReviewFormMessage("No pudimos enviar la reseña. Intentá nuevamente en unos minutos.");
  } finally {
    state.reviewSubmitting = false;
    setReviewFormBusy(false);
  }
}

function renderPage(model) {
  state.content = model.content;
  state.photos = model.photos;
  state.galleryPhotos = state.photos.slice(1);
  state.categories = getGalleryCategories(model.content.gallery?.customCategories, state.galleryPhotos);
  // El modo demo depende de la configuración del build, nunca de un flag
  // obsoleto que pueda haber quedado guardado dentro de site_content.
  state.isDemo = state.config.demo === true;
  state.category = "all";
  setBrand(model.content);
  renderHero(model.content);
  renderFacts(model.content);
  renderAbout(model.content);
  renderGallerySection(model.content);
  renderGallery();
  renderEquipment(model.content);
  renderVideos(model.content);
  renderAvailability(model.content);
  renderLocation(model.content);
  prepareReviewsSection(model.content);
  renderContact(model.content);
}

/* ---------- Visor de fotos ---------- */

function lightboxItems() {
  return state.lightboxSource === "review" ? state.reviewLightboxItems : state.filtered;
}

function renderLightbox({ animate = false } = {}) {
  const items = lightboxItems();
  const photo = items[state.lightboxIndex];
  if (!photo) return;
  const isReview = state.lightboxSource === "review";
  const image = $("#lightbox-image");
  const error = $("#lightbox-error");
  const url = isReview ? photo.url : resolvePhotoUrl(photo, state.config);
  error.hidden = true;
  image.hidden = false;
  image.classList.remove("is-broken");
  if (image.src !== new URL(url, document.baseURI).href) image.src = url;
  image.alt = isReview ? photo.alt : `${photo.title}. ${photo.description}`;
  $("#lightbox-count").textContent = `${state.lightboxIndex + 1} / ${items.length}`;
  $("#lightbox-category").textContent = isReview ? "Foto de reseña" : categoryLabel(photo.category, state.categories);
  $("#lightbox-title").textContent = photo.title;
  $("#lightbox-description").textContent = photo.description;
  const hint = $("#lightbox-hint");
  if (hint) {
    hint.textContent = isReview
      ? "Deslizá para recorrer las fotos de esta reseña."
      : "En el celular, deslizá la foto para recorrer la galería.";
  }

  const multiple = items.length > 1;
  $("#lightbox-prev").disabled = !multiple;
  $("#lightbox-next").disabled = !multiple;
  if (animate && !prefersReducedMotion()) {
    image.animate([{ opacity: 0.2, transform: "scale(0.994)" }, { opacity: 1, transform: "scale(1)" }], {
      duration: 240,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    });
  }
}

function openLightbox(index) {
  if (!state.filtered.length) return;
  state.lightboxSource = "gallery";
  state.reviewLightboxItems = [];
  const length = state.filtered.length;
  state.lightboxIndex = ((Number(index) % length) + length) % length;
  state.lightboxTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  renderLightbox();
  const dialog = $("#lightbox");
  if (!dialog.open) dialog.showModal();
  lockScroll(true);
}

function openReviewLightbox(review, index) {
  const urls = Array.isArray(review.photo_urls) ? review.photo_urls : [];
  if (!urls.length) return;
  state.lightboxSource = "review";
  state.reviewLightboxItems = urls.map((url, photoIndex) => ({
    url,
    alt: `Foto ${photoIndex + 1} de la reseña de ${review.name}`,
    title: `Foto de ${review.name}`,
    description: review.comment,
  }));
  const length = state.reviewLightboxItems.length;
  state.lightboxIndex = ((Number(index) % length) + length) % length;
  state.lightboxTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  renderLightbox();
  const dialog = $("#lightbox");
  if (!dialog.open) dialog.showModal();
  lockScroll(true);
}

function closeLightbox() {
  const dialog = $("#lightbox");
  if (dialog.open) dialog.close();
}

function stepLightbox(direction) {
  const length = lightboxItems().length;
  if (length < 2) return;
  state.lightboxIndex = (state.lightboxIndex + direction + length) % length;
  renderLightbox({ animate: true });
}

function bindLightbox() {
  const dialog = $("#lightbox");
  const stage = $("#lightbox-stage");
  const image = $("#lightbox-image");
  const error = $("#lightbox-error");

  $("#gallery-track").addEventListener("click", (event) => {
    const trigger = event.target instanceof Element ? event.target.closest("[data-photo-id]") : null;
    if (!trigger) return;
    const index = state.filtered.findIndex((photo) => photo.id === trigger.dataset.photoId);
    if (index >= 0) openLightbox(index);
  });

  $("#lightbox-prev").addEventListener("click", () => stepLightbox(-1));
  $("#lightbox-next").addEventListener("click", () => stepLightbox(1));
  $("#lightbox-close").addEventListener("click", closeLightbox);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeLightbox();
  });
  dialog.addEventListener("close", () => {
    lockScroll(false);
    image.removeAttribute("src");
    if (state.lightboxTrigger instanceof HTMLElement) focusWithoutScroll(state.lightboxTrigger);
    state.lightboxTrigger = null;
    state.lightboxSource = "gallery";
    state.reviewLightboxItems = [];
  });
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepLightbox(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stepLightbox(1);
    } else if (event.key === "Home") {
      event.preventDefault();
      state.lightboxIndex = 0;
      renderLightbox({ animate: true });
    } else if (event.key === "End") {
      event.preventDefault();
      state.lightboxIndex = Math.max(0, lightboxItems().length - 1);
      renderLightbox({ animate: true });
    }
  });

  image.addEventListener("load", () => {
    image.hidden = false;
    error.hidden = true;
  });
  image.addEventListener("error", () => {
    image.hidden = true;
    error.hidden = false;
  });

  stage.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    state.swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // captura opcional: el gesto sigue funcionando dentro del escenario
    }
  });
  stage.addEventListener("pointerup", (event) => {
    if (!state.swipe || state.swipe.id !== event.pointerId) return;
    const dx = event.clientX - state.swipe.x;
    const dy = event.clientY - state.swipe.y;
    state.swipe = null;
    try {
      stage.releasePointerCapture(event.pointerId);
    } catch {
      // sin captura previa
    }
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.15) stepLightbox(dx < 0 ? 1 : -1);
  });
  stage.addEventListener("pointercancel", () => {
    state.swipe = null;
  });
  stage.addEventListener("dragstart", (event) => event.preventDefault());
}

/* ---------- Menú móvil ---------- */

function bindMenu() {
  const dialog = $("#mobile-menu");
  const trigger = $("#menu-open");
  const close = () => {
    if (dialog.open) dialog.close();
  };
  trigger.addEventListener("click", () => {
    if (dialog.open) return;
    dialog.showModal();
    trigger.setAttribute("aria-expanded", "true");
    lockScroll(true);
  });
  $("#menu-close").addEventListener("click", close);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener("close", () => {
    trigger.setAttribute("aria-expanded", "false");
    lockScroll(false);
    focusWithoutScroll(trigger);
  });
  for (const link of $$("[data-menu-close]", dialog)) {
    link.addEventListener("click", close);
  }
}

/* ---------- Portapapeles ---------- */

async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const helper = document.createElement("textarea");
  helper.className = "visually-hidden";
  helper.value = text;
  helper.setAttribute("readonly", "");
  document.body.append(helper);
  helper.select();
  const copied = document.execCommand("copy");
  helper.remove();
  if (!copied) throw new Error("copy_failed");
}

function openVideoDialog(videoId) {
  const embedUrl = youtubeEmbedUrl(videoId);
  const watchUrl = youtubeWatchUrl(videoId);
  if (!embedUrl || !watchUrl) return;
  const dialog = $("#video-dialog");
  const player = $("#video-dialog-player");
  if (!dialog || !player) return;
  const video = state.content?.videos?.find((item) => item.youtubeId === videoId);
  const title = video?.title || "Video de la casa";
  $("#video-dialog-title").textContent = title;
  const direct = $("#video-dialog-link");
  if (direct) direct.setAttribute("href", watchUrl);
  setChildren(player);
  player.append(
    el("iframe", {
      class: "video-dialog__frame",
      src: embedUrl,
      title: `Video: ${title}`,
      allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
      allowfullscreen: true,
      referrerpolicy: "strict-origin-when-cross-origin",
    }),
  );
  if (!dialog.open) dialog.showModal();
  lockScroll(true);
}

function closeVideoDialog() {
  const dialog = $("#video-dialog");
  if (dialog?.open) dialog.close();
}

function bindVideoDialog() {
  const dialog = $("#video-dialog");
  if (!dialog) return;
  $("#video-dialog-close").addEventListener("click", closeVideoDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeVideoDialog();
  });
  dialog.addEventListener("close", () => {
    setChildren($("#video-dialog-player"));
    lockScroll(false);
  });
}

/* ---------- Eventos estáticos ---------- */

function bindStaticUi() {
  bindMenu();
  bindLightbox();
  bindVideoDialog();
  $("#videos-grid").addEventListener("click", (event) => {
    const trigger = event.target instanceof Element ? event.target.closest("[data-video-id]") : null;
    if (trigger) openVideoDialog(trigger.dataset.videoId);
  });
  $("#review-form").addEventListener("submit", handleReviewSubmit);
  $("#review-photos").addEventListener("change", handleReviewPhotoSelection);
  $("#review-photos-preview").addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-review-photo-remove]") : null;
    if (button) removeSelectedReviewPhoto(Number(button.dataset.reviewPhotoRemove));
  });
  $("#reviews-list").addEventListener("click", (event) => {
    const trigger = event.target instanceof Element ? event.target.closest("[data-review-photo-index]") : null;
    if (!trigger) return;
    const review = state.reviews.find((item) => item.id === trigger.dataset.reviewId);
    if (review) openReviewLightbox(review, Number(trigger.dataset.reviewPhotoIndex));
  });

  $("#gallery-filters").addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest(".filter") : null;
    if (!button || button.disabled) return;
    setGalleryFilter(button.dataset.category);
  });
  $("#gallery-empty").addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-show-all]") : null;
    if (button) setGalleryFilter("all");
  });
  $("#facts").addEventListener("click", handleFactDetailClick);
  document.addEventListener("pointerdown", handleFactDetailOutside);
  document.addEventListener("keydown", handleFactDetailKeydown);
  $("#availability-content").addEventListener("click", handleAvailabilityCalendarClick);
  $("#availability-content").addEventListener("keydown", handleAvailabilityCalendarKeydown);
  $("#gallery-prev").addEventListener("click", () => scrollGallery(-1));
  $("#gallery-next").addEventListener("click", () => scrollGallery(1));
  $("#gallery-viewport").addEventListener("scroll", onGalleryScroll, { passive: true });
  window.addEventListener("resize", debounce(updateGalleryControls, 120));
  window.addEventListener("resize", debounce(syncStickyHeaderOffset, 120), { passive: true });
  window.addEventListener("scroll", syncBackToTop, { passive: true });
  window.addEventListener("resize", debounce(syncBackToTop, 120), { passive: true });
  window.addEventListener("scroll", syncFloatingVisibility, { passive: true });
  window.addEventListener("resize", debounce(syncFloatingVisibility, 120), { passive: true });
  if ("ResizeObserver" in window) {
    const header = $("#site-header");
    if (header) new ResizeObserver(syncStickyHeaderOffset).observe(header);
  }

  $("#contact-copy").addEventListener("click", async () => {
    const phone = state.content?.contact?.phone ?? "";
    if (!phone) return;
    try {
      await copyToClipboard(phone);
      announce("Número copiado al portapapeles.");
    } catch {
      announce("No pudimos copiar el número. Mantené presionado el teléfono para copiarlo.", { tone: "error", timeout: 5000 });
    }
  });

  $("#back-to-top").addEventListener("click", () => {
    const reduceMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  });

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target.closest("[data-whatsapp-cta]") : null;
    if (!target) return;
    const menu = $("#mobile-menu");
    if (menu?.open) menu.close();
    if (state.whatsappIsExample) {
      event.preventDefault();
      announce("Este es un número de ejemplo. Configurá el WhatsApp real desde el panel privado.", { timeout: 5200 });
    }
  });

  $("#retry-load").addEventListener("click", () => window.location.reload());
}

async function init() {
  initIcons();
  state.config = readConfig();
  bindStaticUi();
  if (state.config.invalid) {
    showState("fatal");
    return;
  }
  try {
    const model = await loadModel(state.config);
    if (model.kind === "empty") {
      showState("empty");
      return;
    }
    renderPage(model);
    showSite();
    if (state.content?.reviews?.enabled) void loadLandingReviews();
  } catch {
    showState("fatal");
  }
}

init();
