import {
  AC_MODES,
  AVAILABILITY_STATUSES,
  CATEGORY_IDS,
  CONTENT_MAX_BYTES,
  FACT_ICON_OPTIONS,
  LIMITS,
  MAX_PHOTOS,
  MAX_CUSTOM_CATEGORIES,
  PHOTO_BUCKET,
  REVIEW_PHOTOS_BUCKET,
  CATEGORY_LABEL_MAX,
  CATEGORY_SLUG_MAX,
  NEARBY_DRAFT_PREFIX,
  REFERENCE_LOCATION_INTRO,
  REFERENCE_MAP_URL,
  REVIEW_LIMITS,
  REVIEW_STATUSES,
  categoryLabel,
  cleanLine,
  cleanText,
  contentForAdmin,
  getGalleryCategories,
  isValidCategorySlug,
  looksLikeSecretKey,
  newId,
  normalizeCategoryLabel,
  normalizeCategorySlug,
  normalizeAvailabilityStatus,
  normalizePhotoRow,
  normalizeReviewInput,
  normalizeReviewRow,
  nearbyDraftSuggestions,
  prepareContentForSave,
  resolvePhotoUrl,
  safeReviewPhotoSignedUrl,
  validateContent,
} from "./schema.js";
import { demoContent, demoPhotos } from "./demo.js";
import { icon } from "./icons.js";
import { announce, el, focusWithoutScroll, lockScroll, prefersReducedMotion, setChildren } from "./dom.js";
import {
  PHOTO_CROP,
  clampCropState,
  createCropSource,
  defaultCropState,
  detectCropAspect,
  describeImageError,
  exportCroppedImage,
  getCropAspect,
  getCropFrame,
  getMinCropZoom,
  renderCropPreview,
} from "./images.js";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const TABS = ["contenido", "galeria", "equipamiento", "ubicacion", "videos", "resenas", "disponibilidad"];
const TAB_COPY = {
  contenido: {
    title: "Contenido de la casa",
    intro: "Editá los textos que se muestran en la landing. Los cambios se publican al guardar.",
  },
  galeria: {
    title: "Galería de fotos",
    intro: "La portada se gestiona aparte de la galería. La galería alimenta el carrusel y sus filtros por ambiente.",
  },
  equipamiento: {
    title: "Equipamiento y confort",
    intro: "Cargá los aires acondicionados, baños y comodidades con la misma estructura con la que se muestran en la landing.",
  },
  ubicacion: {
    title: "Ubicación y contacto",
    intro: "Configurá el mapa, los puntos de cercanía y los canales de contacto directo.",
  },
  videos: {
    title: "Videos de YouTube",
    intro: "Agregá videos opcionales. Si no hay ninguno, la sección no aparece en la landing.",
  },
  resenas: {
    title: "Reseñas de clientes",
    intro: "Decidí si la sección se muestra y moderá las reseñas antes de publicarlas.",
  },
  disponibilidad: {
    title: "Disponibilidad y precios",
    intro: "Cargá tarifas de referencia, pintá el calendario de disponibilidad y decidí si se publica en la landing.",
  },
};

const state = {
  config: { supabaseUrl: "", supabaseKey: "", demo: true },
  client: null,
  demo: false,
  workspaceActive: false,
  enteringWorkspace: false,
  userEmail: "",
  content: null,
  version: 0,
  baseline: null,
  hasRemoteContent: false,
  photos: [],
  tab: "contenido",
  contentBusy: false,
  photoBusy: false,
  photoDialogBusy: false,
  photoDraft: null,
  cropDrag: null,
  confirmAction: null,
  loginBusy: false,
  reviews: [],
  reviewsBusy: false,
  reviewsError: "",
  reviewDraft: null,
};
const demoBlobUrls = new Set();
let fieldSequence = 0;
let photoFileSequence = 0;
const availabilityEditor = {
  month: "",
  anchor: "",
  start: "",
  end: "",
  anchorActive: false,
  editingEndpoint: "",
  pointer: null,
  note: "",
};
const REVIEW_COLUMNS = "id,name,rating,comment,status,created_at,updated_at,approved_at,photo_paths";
const DEMO_REVIEWS = [
  {
    id: "demo-review-1",
    name: "Lucía y Mateo",
    rating: 5,
    comment: "La casa es todavía más linda que en las fotos. Todo estaba impecable y el jardín fue el lugar favorito de la estadía.",
    status: "approved",
    created_at: "2026-11-18T15:20:00.000Z",
    updated_at: "2026-11-18T15:20:00.000Z",
    approved_at: "2026-11-19T10:00:00.000Z",
  },
  {
    id: "demo-review-2",
    name: "Sofía",
    rating: 4,
    comment: "Muy cómoda para cuatro personas y bien ubicada. La atención fue rápida y amable desde el primer mensaje.",
    status: "pending",
    created_at: "2026-12-02T11:05:00.000Z",
    updated_at: "2026-12-02T11:05:00.000Z",
    approved_at: null,
  },
  {
    id: "demo-review-3",
    name: "Martín",
    rating: 5,
    comment: "Volveríamos sin dudarlo. El living y la luz de la tarde hacen que sea difícil querer salir.",
    status: "hidden",
    created_at: "2026-11-01T18:40:00.000Z",
    updated_at: "2026-11-02T09:15:00.000Z",
    approved_at: "2026-11-02T09:15:00.000Z",
  },
];

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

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

function getAt(target, path) {
  return path.split(".").reduce((value, key) => (value == null ? undefined : value[key]), target);
}

function setAt(target, path, value) {
  const keys = path.split(".");
  let cursor = target;
  for (let index = 0; index < keys.length - 1; index += 1) {
    const key = keys[index];
    if (cursor[key] == null || typeof cursor[key] !== "object") {
      cursor[key] = /^\d+$/.test(keys[index + 1]) ? [] : {};
    }
    cursor = cursor[key];
  }
  cursor[keys[keys.length - 1]] = value;
}

function sortPhotos(photos) {
  return photos.slice().sort((a, b) => a.sort_order - b.sort_order || String(a.created_at).localeCompare(String(b.created_at)));
}

function tabForPath(path) {
  if (path === "gallery.title" || path === "gallery.intro") return "galeria";
  if (path.startsWith("equipment.")) return "equipamiento";
  if (path.startsWith("location.") || path.startsWith("contact.")) return "ubicacion";
  if (path.startsWith("videos.")) return "videos";
  if (path.startsWith("reviews.")) return "resenas";
  if (path.startsWith("availability.")) return "disponibilidad";
  return "contenido";
}

function initIcons() {
  for (const slot of $$("[data-icon]")) {
    if (slot.childElementCount > 0) continue;
    slot.append(icon(slot.dataset.icon, { size: 20 }));
  }
}

function applyBrandLabels() {
  const brand = state.content?.brand;
  const name = brand?.name || "Casa Los Talas";
  const tagline = brand?.tagline || "Alquiler temporario";
  for (const node of $$("[data-brand-name]")) node.textContent = name;
  for (const node of $$("[data-brand-tagline]")) node.textContent = tagline;
  document.title = `Panel privado · ${name}`;
}

/* ---------- Constructores de formulario ---------- */

function nextFieldId() {
  fieldSequence += 1;
  return `admin-field-${fieldSequence}`;
}

function makeField({
  label,
  path,
  type = "text",
  hint = "",
  placeholder = "",
  maxlength,
  min,
  max,
  step,
  rows = 3,
  wide = false,
  required = false,
  group = "",
  options = null,
}) {
  const id = nextFieldId();
  const attrs = {
    id,
    name: path,
    class: "field__control",
    dataset: { model: path },
    autocomplete: "off",
  };
  if (required) attrs.required = true;
  if (hint || placeholder) attrs["aria-describedby"] = hint ? `${id}-hint` : undefined;
  if (placeholder) attrs.placeholder = placeholder;

  let control;
  if (type === "textarea") {
    control = el("textarea", { ...attrs, rows: String(rows), maxlength: maxlength ?? undefined });
  } else if (type === "select") {
    control = el(
      "select",
      attrs,
      ...(options ?? []).map((option) => el("option", { value: option.id, text: option.label })),
    );
  } else {
    control = el("input", {
      ...attrs,
      type,
      maxlength: type === "number" ? undefined : maxlength ?? undefined,
      min: type === "number" ? String(min ?? 0) : undefined,
      max: type === "number" ? String(max ?? 999999) : undefined,
      step: type === "number" ? String(step ?? 1) : undefined,
      inputmode: type === "number" ? "numeric" : undefined,
    });
  }

  const hintNode = hint ? el("p", { id: `${id}-hint`, class: "field__hint", text: hint }) : null;
  const wrapper = el(
    "div",
    {
      class: ["field", wide ? "field--wide" : ""],
      dataset: group ? { fieldGroup: group } : {},
    },
    el(
      "label",
      { class: "field__label", for: id },
      label,
      required ? el("span", { class: "field__required", text: " *", "aria-hidden": "true" }) : null,
    ),
    control,
    hintNode,
  );
  return wrapper;
}

function makeCheckbox({ label, path, description = "", hint = "", wide = false }) {
  const id = nextFieldId();
  const control = el("input", { id, type: "checkbox", name: path, dataset: { model: path } });
  const copy = el("span", {}, el("strong", { text: label }), description ? el("span", { text: description }) : null);
  return el(
    "div",
    { class: ["field", wide ? "field--wide" : ""] },
    el("label", { class: "checkbox-field", for: id }, control, copy),
    hint ? el("p", { class: "field__hint", text: hint }) : null,
  );
}

function fieldGrid(children) {
  return el("div", { class: "field-grid" }, ...children.filter(Boolean));
}

function panelSection(title, description, children, extraClass = "") {
  return el(
    "section",
    { class: ["panel-section", extraClass] },
    el(
      "header",
      { class: "panel-section__head" },
      el("h2", { text: title }),
      description ? el("p", { text: description }) : null,
    ),
    ...children.filter(Boolean),
  );
}

function actionButton(iconName, label, data, { disabled = false, danger = false } = {}) {
  const button = el(
    "button",
    {
      class: ["icon-button", "icon-button--quiet", danger ? "icon-button--danger" : ""],
      type: "button",
      "aria-label": label,
      title: label,
      dataset: data,
      disabled,
    },
    icon(iconName, { size: 18 }),
  );
  return button;
}

const REPEATERS = {
  facts: {
    path: "facts.items",
    title: "Fichas rápidas",
    desc: "Cuadros chicos con un ícono y una etiqueta breve. Al tocarlos se abre su detalle. Podés agregar, quitar y reordenar.",
    addLabel: "Agregar ficha",
    empty: "No hay fichas cargadas. Agregá la primera para mostrarla debajo de la portada.",
    label: (index) => `Ficha ${index + 1}`,
    create: () => ({ id: newId("fact"), icon: "info", label: "", detail: "" }),
    fields: (path) => [
      makeField({ label: "Ícono", path: `${path}.icon`, type: "select", options: FACT_ICON_OPTIONS, required: true }),
      makeField({
        label: "Etiqueta breve",
        path: `${path}.label`,
        placeholder: "Ej.: Piscina",
        maxlength: LIMITS.factLabel,
        required: true,
        hint: "Se muestra debajo del ícono y también se lee en lectores de pantalla. Usá una palabra o abreviatura corta.",
      }),
      makeField({
        label: "Detalle / nota (opcional)",
        path: `${path}.detail`,
        type: "textarea",
        rows: 2,
        maxlength: LIMITS.factDetail,
        wide: true,
        placeholder: "Ej.: Grande y climatizada.",
        hint: "Se muestra en el panel al tocar la ficha. Podés dejarlo vacío.",
      }),
    ],
  },
  airConditioners: {
    path: "equipment.airConditioners",
    title: "Aires acondicionados",
    desc: "Cada fila representa un equipo. Indicá el ambiente donde está, su capacidad en frigorías y si enfría, calienta o ambas cosas.",
    addLabel: "Agregar aire acondicionado",
    empty: "Todavía no cargaste aires acondicionados.",
    label: (index) => `Aire acondicionado ${index + 1}`,
    create: () => ({ id: newId("ac"), space: "", frigorias: 3000, mode: "frio-calor" }),
    fields: (path) => [
      makeField({
        label: "Ambiente",
        path: `${path}.space`,
        placeholder: "Ej.: Living y comedor",
        maxlength: LIMITS.acSpace,
        required: true,
      }),
      makeField({ label: "Frigorías", path: `${path}.frigorias`, type: "number", min: 500, max: 30000, step: 100, required: true }),
      makeField({ label: "Frío / calor", path: `${path}.mode`, type: "select", options: AC_MODES, required: true }),
    ],
  },
  bathrooms: {
    path: "equipment.bathrooms",
    title: "Baños",
    desc: "Describí cada baño: si es en suite, el tipo de ducha y cómo se calienta el agua.",
    addLabel: "Agregar baño",
    empty: "Todavía no cargaste baños.",
    label: (index) => `Baño ${index + 1}`,
    create: () => ({ id: newId("bath"), name: "", enSuite: false, shower: "", hotWater: "" }),
    fields: (path) => [
      makeField({ label: "Nombre del baño", path: `${path}.name`, placeholder: "Ej.: Baño principal", maxlength: LIMITS.bathName, required: true }),
      makeCheckbox({ label: "Este baño es en suite", path: `${path}.enSuite` }),
      makeField({ label: "Tipo de ducha", path: `${path}.shower`, placeholder: "Ej.: Ducha con mampara", maxlength: LIMITS.showerType, required: true }),
      makeField({ label: "Agua caliente", path: `${path}.hotWater`, placeholder: "Ej.: Termotanque", maxlength: LIMITS.hotWater, required: true }),
    ],
  },
  heating: {
    path: "equipment.heating",
    title: "Calefacción",
    desc: "Sistemas disponibles para los días fríos.",
    addLabel: "Agregar calefacción",
    empty: "Todavía no cargaste sistemas de calefacción.",
    label: (index) => `Calefacción ${index + 1}`,
    create: () => ({ id: newId("heating"), title: "", detail: "" }),
    fields: (path) => [
      makeField({ label: "Título", path: `${path}.title`, placeholder: "Ej.: Calefacción central", maxlength: LIMITS.itemTitle, required: true }),
      makeField({ label: "Detalle", path: `${path}.detail`, type: "textarea", rows: 2, placeholder: "Ej.: Radiadores en living y dormitorios.", maxlength: LIMITS.itemDetail }),
    ],
  },
  kitchen: {
    path: "equipment.kitchen",
    title: "Cocina",
    desc: "Lo que encontrarán para cocinar y comer.",
    addLabel: "Agregar equipamiento de cocina",
    empty: "Todavía no cargaste equipamiento de cocina.",
    label: (index) => `Cocina ${index + 1}`,
    create: () => ({ id: newId("kitchen"), title: "", detail: "" }),
    fields: (path) => [
      makeField({ label: "Título", path: `${path}.title`, placeholder: "Ej.: Cocina equipada", maxlength: LIMITS.itemTitle, required: true }),
      makeField({ label: "Detalle", path: `${path}.detail`, type: "textarea", rows: 2, placeholder: "Ej.: Horno, anafe y heladera.", maxlength: LIMITS.itemDetail }),
    ],
  },
  extras: {
    path: "equipment.extras",
    title: "Extras",
    desc: "Servicios y comodidades que suman a la estadía.",
    addLabel: "Agregar extra",
    empty: "Todavía no cargaste extras.",
    label: (index) => `Extra ${index + 1}`,
    create: () => ({ id: newId("extras"), title: "", detail: "" }),
    fields: (path) => [
      makeField({ label: "Título", path: `${path}.title`, placeholder: "Ej.: Wi-Fi de alta velocidad", maxlength: LIMITS.itemTitle, required: true }),
      makeField({ label: "Detalle", path: `${path}.detail`, type: "textarea", rows: 2, placeholder: "Contá qué incluye o para qué sirve.", maxlength: LIMITS.itemDetail }),
    ],
  },
  nearby: {
    path: "location.nearby",
    title: "Puntos de cercanía",
    desc: "Lugares útiles o atractivos cerca de la casa. Verificá nombres y distancias antes de publicar: las sugerencias base son orientativas.",
    addLabel: "Agregar lugar",
    empty: "Todavía no cargaste puntos de cercanía. Podés sumar las sugerencias base como borradores y verificarlas antes de guardar.",
    label: (index) => `Lugar ${index + 1}`,
    create: () => ({ id: newId("nearby"), name: "", detail: "" }),
    fields: (path) => [
      makeField({ label: "Nombre", path: `${path}.name`, placeholder: "Ej.: Río / balneario", maxlength: LIMITS.nearbyName, required: true }),
        makeField({ label: "Referencia", path: `${path}.detail`, type: "textarea", rows: 2, placeholder: "Ej.: Referencia a verificar (sin distancia confirmada).", maxlength: LIMITS.nearbyDetail }),
        makeField({
          label: "Enlace de ruta o destino (opcional)",
          path: `${path}.routeUrl`,
          maxlength: LIMITS.routeUrl,
          wide: true,
          placeholder: "https://maps.app.goo.gl/... o solo el nombre/la dirección del lugar",
          hint: "Acepta URLs HTTPS oficiales de Google Maps (maps, dir o enlaces cortos). Si escribís solo un destino y cargaste el origen de la casa, armamos https://www.google.com/maps/dir/ automáticamente.",
        }),
    ],
  },
  videos: {
    path: "videos",
    title: "Videos de YouTube",
    desc: "Opcional. Pegá el enlace de cada video; el título puede quedar vacío. La sección se oculta si no hay ningún video válido.",
    addLabel: "Agregar video",
    empty: "Todavía no cargaste videos.",
    label: (index) => `Video ${index + 1}`,
    create: () => ({ id: newId("video"), title: "", link: "" }),
    fields: (path) => [
      makeField({ label: "Título (opcional)", path: `${path}.title`, placeholder: "Ej.: Una tarde en Casa Los Talas", maxlength: LIMITS.videoTitle }),
      makeField({
        label: "Enlace de YouTube",
        path: `${path}.link`,
        placeholder: "https://youtu.be/...",
        maxlength: LIMITS.videoLink,
        hint: "Acepta youtu.be, /shorts/, watch?v= o /embed/ por HTTPS. El reproductor usa youtube-nocookie y el video se abre en un modal.",
      }),
    ],
  },
  prices: {
    path: "availability.prices",
    title: "Precios de referencia",
    desc: "Opcional. Cargá los períodos que quieras mostrar. Las filas vacías no bloquean el guardado.",
    addLabel: "Agregar precio",
    empty: "Todavía no cargaste precios de referencia.",
    label: (index) => `Precio ${index + 1}`,
    create: () => ({ id: newId("price"), period: "", amount: "", note: "" }),
    fields: (path) => [
      makeField({ label: "Período", path: `${path}.period`, placeholder: "Ej.: Por noche", maxlength: LIMITS.pricePeriod, required: true }),
      makeField({ label: "Precio", path: `${path}.amount`, placeholder: "Ej.: $ 120.000", maxlength: LIMITS.priceAmount, required: true }),
      makeField({ label: "Nota (opcional)", path: `${path}.note`, placeholder: "Ej.: Mínimo 2 noches", maxlength: LIMITS.priceNote }),
    ],
  },
};

function isNearbyDraft(item) {
  return typeof item?.detail === "string" && item.detail.startsWith(NEARBY_DRAFT_PREFIX);
}

function addNearbyDraftSuggestions(list) {
  let added = 0;
  for (const suggestion of nearbyDraftSuggestions()) {
    if (list.length >= LIMITS.maxListItems) break;
    if (list.some((item) => String(item?.name ?? "").trim().toLowerCase() === suggestion.name.toLowerCase())) continue;
    list.push({ id: newId("nearby"), name: suggestion.name, detail: suggestion.detail });
    added += 1;
  }
  return added;
}

/** El contenido de ejemplo arranca con la referencia real y borradores sin distancias inventadas. */
function applyDemoLocationDefaults(content) {
  if (!content?.location) return;
  content.location.mapInput = REFERENCE_MAP_URL;
  content.location.mapEmbedUrl = "";
  content.location.mapLink = REFERENCE_MAP_URL;
  content.location.intro = REFERENCE_LOCATION_INTRO;
  content.location.nearby = nearbyDraftSuggestions().map((item) => ({ ...item, id: newId("nearby") }));
}

function createNearbyReference() {
  return el(
    "div",
    { class: "repeater__empty", id: "nearby-reference" },
    el(
      "p",
      {},
      el("strong", { text: "Referencia de ubicación: " }),
      el("a", {
        href: REFERENCE_MAP_URL,
        target: "_blank",
        rel: "noopener noreferrer",
        id: "nearby-reference-link",
        text: "Ver ubicación en Google Maps",
      }),
      el("span", { text: " (enlace corto)." }),
    ),
    el("p", {
      text: "Las filas base son borradores orientativos, sin distancias ni comercios confirmados. Verificá cada lugar en el mapa antes de publicar.",
    }),
    el(
      "button",
      { class: "button button--outline button--sm", type: "button", dataset: { listAction: "add-suggestions", list: "nearby" } },
      icon("plus", { size: 16 }),
      "Cargar sugerencias base",
    ),
  );
}

function createRepeater(key) {
  const config = REPEATERS[key];
  return el(
    "section",
    { class: "repeater", dataset: { repeater: key } },
    el(
      "header",
      { class: "repeater__head" },
      el(
        "div",
        { class: "repeater__heading" },
        el("h2", { class: "repeater__title", text: config.title }),
        el("p", { class: "repeater__desc", text: config.desc }),
      ),
      el(
        "button",
        { class: "button button--outline button--sm", type: "button", dataset: { listAction: "add-item", list: key } },
        icon("plus", { size: 16 }),
        config.addLabel,
      ),
    ),
    ...(key === "nearby" ? [createNearbyReference()] : []),
    el("div", { class: "repeater__list", dataset: { listContainer: key } }),
  );
}

function renderRepeater(key) {
  const config = REPEATERS[key];
  const container = $(`[data-list-container="${key}"]`);
  if (!container) return;
  const items = getAt(state.content, config.path);
  const list = Array.isArray(items) ? items : [];
  if (!list.length) {
    setChildren(container, el("p", { class: "repeater__empty", text: config.empty }));
    return;
  }
  setChildren(
    container,
    ...list.map((item, index) => {
      const path = `${config.path}.${index}`;
      const label = config.label(index);
      const draft = key === "nearby" && isNearbyDraft(item);
      const itemLabel = key === "facts" && typeof item?.label === "string" ? item.label.trim() : "";
      const rowLabel = itemLabel ? `${label} · ${itemLabel}` : label;
      const title = draft ? `${rowLabel} · ${NEARBY_DRAFT_PREFIX}` : rowLabel;
      const head = el(
        "div",
        { class: "repeater__item-head" },
        el("h3", { class: "repeater__item-title", text: title }),
        el(
          "div",
          { class: "repeater__item-actions" },
          actionButton("arrowUp", `Subir ${label}`, { listAction: "move-item", list: key, index: String(index), dir: "-1" }, { disabled: index === 0 }),
          actionButton("arrowDown", `Bajar ${label}`, { listAction: "move-item", list: key, index: String(index), dir: "1" }, { disabled: index === list.length - 1 }),
          actionButton("trash", `Quitar ${label}`, { listAction: "remove-item", list: key, index: String(index) }, { danger: true }),
        ),
      );
      return el(
        "div",
        { class: "repeater__item", role: "group", "aria-label": title },
        head,
        fieldGrid(config.fields(path)),
      );
    }),
  );
}

function renderAllRepeaters() {
  for (const key of Object.keys(REPEATERS)) renderRepeater(key);
}

const adminAvailabilityMonthFormatter = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
const adminAvailabilityDayFormatter = new Intl.DateTimeFormat("es-AR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const adminAvailabilityShortDateFormatter = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const ADMIN_WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const ADMIN_AVAILABILITY_STATUS_LABELS = new Map(AVAILABILITY_STATUSES.map((status) => [status.id, status.label]));
let availabilityEditorStyleSheet = null;

function installAvailabilityEditorStyles() {
  if (availabilityEditorStyleSheet) return;
  const cssText = [
    ".availability-editor { display: flex; min-width: 0; flex-direction: column; gap: 1rem; }",
    ".availability-editor__head .repeater__title { margin: 0; }",
    ".availability-editor__head .repeater__desc { margin: 0.35rem 0 0; }",
    ".availability-editor__toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.65rem 1rem; }",
    ".availability-editor__nav { display: inline-flex; align-items: center; gap: 0.35rem; }",
    ".availability-editor__month { min-width: 9rem; margin: 0; text-align: center; font-family: var(--font-display); font-size: 1.25rem; line-height: 1.2; }",
    ".availability-editor__legend { display: flex; flex-wrap: wrap; gap: 0.3rem 0.85rem; margin: 0; padding: 0; list-style: none; color: var(--color-text-soft); font-size: var(--text-xs); }",
    ".availability-editor__legend li { display: inline-flex; align-items: center; gap: 0.3rem; }",
    ".availability-editor__dot { display: inline-block; width: 0.65rem; height: 0.65rem; flex: none; border-radius: 50%; background: var(--color-success); }",
    ".availability-editor__dot--pending { background: var(--color-warning); }",
    ".availability-editor__dot--booked { background: var(--color-danger); }",
    ".availability-editor__dot--none { border: 1px solid var(--color-border-strong); background: var(--color-bg); }",
    ".availability-editor__calendar-wrap { width: 100%; min-width: 0; overflow-x: auto; }",
    ".availability-editor__calendar { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0.2rem; }",
    ".availability-editor__weekday { padding: 0.1rem 0 0.25rem; color: var(--color-text-soft); font-size: var(--text-xs); font-weight: var(--weight-bold); text-align: center; }",
    ".availability-editor__calendar td { padding: 0; text-align: center; }",
    ".availability-editor__blank { min-width: 0; }",
    ".availability-editor__day { display: flex; width: 100%; min-width: 0; min-height: 2.55rem; align-items: center; justify-content: center; padding: 0.2rem 0; border: 1px solid transparent; border-radius: 0.65rem; background: var(--color-bg); color: var(--color-text); font: inherit; font-size: var(--text-sm); font-weight: var(--weight-bold); line-height: 1; cursor: pointer; touch-action: pan-y; user-select: none; }",
    ".availability-editor__day--none { border-color: var(--color-border); color: var(--color-text-soft); }",
    ".availability-editor__day--available { border-color: transparent; background: var(--color-success-bg); color: var(--color-success); }",
    ".availability-editor__day--pending { background: var(--color-warning-bg); color: var(--color-warning); }",
    ".availability-editor__day--booked { background: var(--color-danger-bg); color: var(--color-danger); }",
    ".availability-editor__day.is-today { border-color: var(--color-accent); }",
    ".availability-editor__day.is-selected { box-shadow: inset 0 0 0 1px var(--color-accent); }",
    ".availability-editor__day.is-start, .availability-editor__day.is-end { border-color: var(--color-accent); box-shadow: inset 0 0 0 2px var(--color-accent); }",
    ".availability-editor__day.is-editing { outline: 2px dashed var(--color-accent); outline-offset: -4px; }",
    ".availability-editor__day:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }",
    ".availability-editor__summary { margin: 0; color: var(--color-text); font-size: var(--text-sm); font-weight: var(--weight-bold); line-height: 1.5; }",
    ".availability-editor__actions { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0.85rem 1rem; }",
    ".availability-editor__states { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; }",
    ".availability-editor__state { display: inline-flex; min-height: 2.75rem; align-items: center; gap: 0.35rem; padding: 0 0.75rem; border: 1px solid var(--color-border-strong); border-radius: var(--radius-pill); background: var(--color-bg); color: var(--color-text); font: inherit; font-size: var(--text-sm); font-weight: var(--weight-bold); line-height: 1.2; cursor: pointer; }",
    ".availability-editor__state:hover:not(:disabled) { border-color: var(--color-text); }",
    ".availability-editor__state:disabled { cursor: not-allowed; opacity: 0.45; }",
    ".availability-editor__state:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }",
    ".availability-editor__state--available { border-color: var(--color-success); }",
    ".availability-editor__state--pending { border-color: var(--color-warning); }",
    ".availability-editor__state--booked { border-color: var(--color-danger); }",
    ".availability-editor__note { min-width: min(100%, 16rem); flex: 1 1 16rem; gap: 0.25rem; }",
    ".availability-editor__note .field__label { margin: 0; }",
    ".availability-editor__note .field__hint { margin: 0.15rem 0 0; }",
    "@media (max-width: 480px) { .availability-editor { gap: 0.8rem; } .availability-editor__calendar { border-spacing: 0.15rem; } .availability-editor__day { min-height: 2.4rem; font-size: var(--text-xs); } .availability-editor__month { min-width: 7.5rem; font-size: 1.1rem; } }",
  ].join("\n");
  if ("adoptedStyleSheets" in document && typeof CSSStyleSheet === "function" && "replaceSync" in CSSStyleSheet.prototype) {
    availabilityEditorStyleSheet = new CSSStyleSheet();
    availabilityEditorStyleSheet.replaceSync(cssText);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, availabilityEditorStyleSheet];
    return;
  }
  if (document.getElementById("availability-editor-styles")) return;
  const style = el("style", { id: "availability-editor-styles" });
  style.textContent = cssText;
  document.head.append(style);
}

function resetAvailabilityEditor() {
  availabilityEditor.month = "";
  availabilityEditor.anchor = "";
  availabilityEditor.start = "";
  availabilityEditor.end = "";
  availabilityEditor.anchorActive = false;
  availabilityEditor.editingEndpoint = "";
  availabilityEditor.pointer = null;
  availabilityEditor.note = "";
}

function adminAvailabilityDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]) ? date : null;
}

function adminAvailabilityIso(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function adminAvailabilityNowIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function adminAvailabilityAddDays(value, days) {
  const date = adminAvailabilityDate(value);
  if (!date) return "";
  date.setUTCDate(date.getUTCDate() + days);
  return adminAvailabilityIso(date);
}

function adminAvailabilityShiftMonth(value, delta) {
  const [year, month] = String(value).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return adminAvailabilityIso(date).slice(0, 7);
}

function adminAvailabilityMonthLabel(value) {
  const date = adminAvailabilityDate(`${value}-01`);
  if (!date) return "";
  const label = adminAvailabilityMonthFormatter.format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function adminAvailabilityDayLabel(value) {
  const date = adminAvailabilityDate(value);
  return date ? adminAvailabilityDayFormatter.format(date) : String(value ?? "");
}

function adminAvailabilityShortDateLabel(value) {
  const date = adminAvailabilityDate(value);
  if (!date) return String(value ?? "");
  const parts = Object.fromEntries(adminAvailabilityShortDateFormatter.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.day} ${parts.month} ${parts.year}`.replace(/\./g, "");
}

function adminAvailabilitySelection() {
  const { start, end } = availabilityEditor;
  if (!start || !end) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}

function adminAvailabilityRangeAt(ranges, iso) {
  for (const range of ranges) {
    if (range.start <= iso && iso <= range.end) return range;
  }
  return null;
}

function adminAvailabilitySelectionSummary() {
  if (availabilityEditor.editingEndpoint) {
    const fixed = availabilityEditor.editingEndpoint === "start" ? availabilityEditor.end : availabilityEditor.start;
    return availabilityEditor.editingEndpoint === "start"
      ? `Ajustando entrada: elegí una fecha anterior al ${adminAvailabilityShortDateLabel(fixed)}. Se conserva el rango actual.`
      : `Ajustando salida: elegí una fecha posterior al ${adminAvailabilityShortDateLabel(fixed)}. Se conserva el rango actual.`;
  }
  if (availabilityEditor.anchorActive) {
    return `Inicio: ${adminAvailabilityShortDateLabel(availabilityEditor.anchor)}. Tocá otro día para cerrar el rango o aplicá un estado a este día.`;
  }
  const selection = adminAvailabilitySelection();
  if (!selection) return "Elegí un día o un rango de días para pintarlo.";
  const start = adminAvailabilityShortDateLabel(selection.start);
  if (selection.start === selection.end) return `Selección: ${start} · 1 día`;
  const end = adminAvailabilityShortDateLabel(selection.end);
  const first = adminAvailabilityDate(selection.start);
  const last = adminAvailabilityDate(selection.end);
  const days = Math.round((last.getTime() - first.getTime()) / 86400000) + 1;
  return `Selección: ${start} – ${end} · ${days} ${days === 1 ? "día" : "días"}`;
}

function syncAvailabilityEditorNote() {
  const selection = adminAvailabilitySelection();
  const ranges = Array.isArray(state.content?.availability?.ranges) ? state.content.availability.ranges : [];
  const exact = selection ? ranges.find((range) => range.start === selection.start && range.end === selection.end) : null;
  availabilityEditor.note = exact?.note ?? "";
}

function clearAvailabilityEditorSelection() {
  availabilityEditor.anchor = "";
  availabilityEditor.start = "";
  availabilityEditor.end = "";
  availabilityEditor.anchorActive = false;
  availabilityEditor.editingEndpoint = "";
  availabilityEditor.pointer = null;
  availabilityEditor.note = "";
}

function renderAvailabilityCalendarEditor({ focusIso = "", focusMonth = "" } = {}) {
  const root = $("#availability-editor");
  if (!root || !state.content?.availability) return;
  const ranges = Array.isArray(state.content.availability.ranges) ? state.content.availability.ranges : [];
  root.dataset.rangeCount = String(ranges.length);
  const today = adminAvailabilityNowIso();
  if (!/^\d{4}-\d{2}$/.test(availabilityEditor.month)) availabilityEditor.month = today.slice(0, 7);
  const month = availabilityEditor.month;
  const [yearValue, monthValue] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(yearValue, monthValue, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(yearValue, monthValue - 1, 1)).getUTCDay() + 6) % 7;
  const selection = adminAvailabilitySelection();
  root.dataset.selectionState = availabilityEditor.editingEndpoint
    ? `editing-${availabilityEditor.editingEndpoint}`
    : availabilityEditor.anchorActive
      ? "picking"
      : selection
        ? "complete"
        : "idle";
  const cells = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${month}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));

  function dayCell(iso) {
    if (!iso) return el("td", { class: "availability-editor__blank" });
    const range = adminAvailabilityRangeAt(ranges, iso);
    const status = range ? normalizeAvailabilityStatus(range.status) : "";
    const statusLabel = range ? (ADMIN_AVAILABILITY_STATUS_LABELS.get(status) ?? "Con estado") : "Sin estado";
    const selected = Boolean(selection && selection.start <= iso && iso <= selection.end);
    const editingThis = Boolean(
      selected &&
      ((availabilityEditor.editingEndpoint === "start" && iso === selection.start) ||
        (availabilityEditor.editingEndpoint === "end" && iso === selection.end)),
    );
    const classes = [
      "availability-editor__day",
      `availability-editor__day--${status || "none"}`,
      selected ? "is-selected" : "",
      selection && iso === selection.start ? "is-start" : "",
      selection && iso === selection.end ? "is-end" : "",
      editingThis ? "is-editing" : "",
      iso === today ? "is-today" : "",
    ];
    const selectionRole = !selected
      ? ""
      : selection.start === selection.end
        ? ", seleccionado"
        : iso === selection.start
          ? ", inicio del rango"
          : iso === selection.end
            ? ", fin del rango"
            : ", dentro del rango";
    const label = `${adminAvailabilityDayLabel(iso)}. ${statusLabel}${range?.note ? `. Nota: ${range.note}` : ""}${selectionRole}`;
    return el(
      "td",
      {},
      el(
        "button",
        {
          type: "button",
          class: classes,
          "aria-label": label,
          "aria-pressed": String(selected),
          "aria-current": iso === today ? "date" : null,
          title: statusLabel,
          dataset: { availabilityDay: iso },
        },
        String(Number(iso.slice(8, 10))),
      ),
    );
  }

  setChildren(
    root,
    el(
      "header",
      { class: "availability-editor__head" },
      el("h2", { class: "repeater__title", id: "availability-editor-title", text: "Calendario de disponibilidad" }),
      el("p", {
        class: "repeater__desc",
        text: "Tocá una fecha de entrada y otra de salida; después podés ampliar o ajustar un extremo. También podés arrastrar con el mouse. Las notas se guardan por tramo.",
      }),
    ),
    el(
      "div",
      { class: "availability-editor__toolbar" },
      el(
        "div",
        { class: "availability-editor__nav", "aria-label": "Navegación por mes" },
        el(
          "button",
          {
            type: "button",
            class: "icon-button icon-button--quiet",
            "aria-label": "Mes anterior",
            dataset: { availabilityMonth: "-1" },
          },
          icon("chevronLeft", { size: 18 }),
        ),
        el("h3", { class: "availability-editor__month", "aria-live": "polite", text: adminAvailabilityMonthLabel(month) }),
        el(
          "button",
          {
            type: "button",
            class: "icon-button icon-button--quiet",
            "aria-label": "Mes siguiente",
            dataset: { availabilityMonth: "1" },
          },
          icon("chevronRight", { size: 18 }),
        ),
      ),
      el(
        "ul",
        { class: "availability-editor__legend", "aria-label": "Referencias de estado" },
        ...AVAILABILITY_STATUSES.map((status) =>
          el(
            "li",
            {},
            el("span", { class: `availability-editor__dot availability-editor__dot--${status.id}`, "aria-hidden": "true" }),
            el("span", { text: status.label }),
          ),
        ),
        el(
          "li",
          {},
          el("span", { class: "availability-editor__dot availability-editor__dot--none", "aria-hidden": "true" }),
          el("span", { text: "Sin estado" }),
        ),
      ),
    ),
    el(
      "div",
      { class: "availability-editor__calendar-wrap" },
      el(
        "table",
        { class: "availability-editor__calendar", "aria-label": `Calendario de ${adminAvailabilityMonthLabel(month)}` },
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            ...ADMIN_WEEKDAYS.map((weekday) =>
              el("th", { scope: "col", class: "availability-editor__weekday", text: weekday }),
            ),
          ),
        ),
        el("tbody", {}, ...weeks.map((week) => el("tr", {}, ...week.map(dayCell)))),
      ),
    ),
    el("p", { class: "availability-editor__summary", role: "status", "aria-live": "polite", text: adminAvailabilitySelectionSummary() }),
    el(
      "div",
      { class: "availability-editor__actions" },
      el(
        "div",
        { class: "availability-editor__states", role: "group", "aria-label": "Aplicar estado a la selección" },
        ...AVAILABILITY_STATUSES.map((status) =>
          el(
            "button",
            {
              type: "button",
              class: `availability-editor__state availability-editor__state--${status.id}`,
              dataset: { availabilityApply: status.id },
              disabled: !selection,
            },
            el("span", { class: `availability-editor__dot availability-editor__dot--${status.id}`, "aria-hidden": "true" }),
            status.label,
          ),
        ),
        el(
          "button",
          {
            type: "button",
            class: "availability-editor__state availability-editor__state--clear",
            dataset: { availabilityClear: "true" },
            disabled: !selection,
          },
          "Quitar estado",
        ),
        el(
          "button",
          {
            type: "button",
            class: "availability-editor__state availability-editor__state--deselect",
            dataset: { availabilityDeselect: "true" },
            disabled: !selection,
          },
          "Limpiar selección",
        ),
      ),
      el(
        "div",
        { class: "field availability-editor__note" },
        el("label", { class: "field__label", for: "availability-editor-note", text: "Nota opcional para la selección" }),
        el("input", {
          id: "availability-editor-note",
          class: "field__control",
          type: "text",
          maxlength: String(LIMITS.availabilityNote),
          autocomplete: "off",
          placeholder: "Ej.: Seña confirmada",
          value: availabilityEditor.note,
        }),
        el("p", { class: "field__hint", text: "Se guarda en el tramo seleccionado. Máximo " + LIMITS.availabilityNote + " caracteres." }),
      ),
    ),
  );
  const focusTarget = focusIso
    ? root.querySelector(`[data-availability-day="${focusIso}"]`)
    : focusMonth
      ? root.querySelector(`[data-availability-month="${focusMonth}"]`)
      : null;
  if (focusTarget) focusWithoutScroll(focusTarget);
}

function selectAvailabilityEditorDay(iso) {
  if (!adminAvailabilityDate(iso)) return;
  const editor = availabilityEditor;
  editor.pointer = null;

  if (editor.editingEndpoint) {
    const editingStart = editor.editingEndpoint === "start";
    const fixed = editingStart ? editor.end : editor.start;
    if (editingStart ? iso >= fixed : iso <= fixed) {
      announce(
        editingStart
          ? "La entrada debe ser anterior a la salida. Se conserva el rango anterior."
          : "La salida debe ser posterior a la entrada. Se conserva el rango anterior.",
        { tone: "error" },
      );
      renderAvailabilityCalendarEditor({ focusIso: iso });
      return;
    }
    if (editingStart) editor.start = iso;
    else editor.end = iso;
    editor.anchor = "";
    editor.anchorActive = false;
    editor.editingEndpoint = "";
    syncAvailabilityEditorNote();
    renderAvailabilityCalendarEditor({ focusIso: iso });
    return;
  }

  if (editor.anchorActive) {
    if (iso === editor.anchor) return;
    editor.start = editor.anchor <= iso ? editor.anchor : iso;
    editor.end = editor.anchor <= iso ? iso : editor.anchor;
    editor.anchorActive = false;
    editor.editingEndpoint = "";
    syncAvailabilityEditorNote();
    renderAvailabilityCalendarEditor({ focusIso: iso });
    return;
  }

  if (editor.start && editor.end) {
    if (editor.start < editor.end && iso === editor.start) {
      editor.editingEndpoint = "start";
      editor.anchor = "";
      renderAvailabilityCalendarEditor({ focusIso: iso });
      return;
    }
    if (editor.start < editor.end && iso === editor.end) {
      editor.editingEndpoint = "end";
      editor.anchor = "";
      renderAvailabilityCalendarEditor({ focusIso: iso });
      return;
    }
    let nextStart = editor.start;
    let nextEnd = editor.end;
    if (iso < editor.start) nextStart = iso;
    else if (iso > editor.end) nextEnd = iso;
    else {
      announce("Ese día ya está dentro del rango seleccionado. Tocá un extremo para ajustarlo o una fecha fuera para ampliarlo.");
      return;
    }
    editor.start = nextStart;
    editor.end = nextEnd;
    editor.anchor = "";
    editor.anchorActive = false;
    editor.editingEndpoint = "";
    syncAvailabilityEditorNote();
    renderAvailabilityCalendarEditor({ focusIso: iso });
    return;
  }

  editor.anchor = iso;
  editor.start = iso;
  editor.end = iso;
  editor.anchorActive = true;
  editor.editingEndpoint = "";
  syncAvailabilityEditorNote();
  renderAvailabilityCalendarEditor({ focusIso: iso });
}

function applyAvailabilityEditorStatus(status) {
  const selection = adminAvailabilitySelection();
  if (!selection) {
    announce("Elegí un día o un rango antes de aplicar un estado.", { tone: "error" });
    return;
  }
  const ranges = Array.isArray(state.content?.availability?.ranges) ? state.content.availability.ranges : [];
  const next = [];
  for (const range of ranges) {
    if (!adminAvailabilityDate(range.start) || !adminAvailabilityDate(range.end) || range.start > range.end) {
      next.push({ ...range });
      continue;
    }
    if (range.end < selection.start || range.start > selection.end) {
      next.push({ ...range });
      continue;
    }
    if (range.start < selection.start) {
      next.push({ ...range, id: newId("range"), end: adminAvailabilityAddDays(selection.start, -1) });
    }
    if (range.end > selection.end) {
      next.push({ ...range, id: newId("range"), start: adminAvailabilityAddDays(selection.end, 1) });
    }
  }
  if (status) {
    next.push({
      id: newId("range"),
      start: selection.start,
      end: selection.end,
      status,
      note: cleanLine(availabilityEditor.note, LIMITS.availabilityNote),
    });
  }
  next.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const merged = [];
  for (const range of next) {
    const previous = merged[merged.length - 1];
    if (
      previous &&
      previous.status === range.status &&
      previous.note === range.note &&
      adminAvailabilityAddDays(previous.end, 1) === range.start
    ) {
      previous.end = range.end;
    } else {
      merged.push({ ...range });
    }
  }
  if (merged.length > LIMITS.maxAvailabilityRanges) {
    announce(`Llegaste al máximo de ${LIMITS.maxAvailabilityRanges} rangos. Quitá o fusioná algunos antes de guardar.`, { tone: "error", timeout: 6000 });
    return;
  }
  setAt(state.content, "availability.ranges", merged);
  availabilityEditor.anchor = "";
  availabilityEditor.anchorActive = false;
  availabilityEditor.editingEndpoint = "";
  availabilityEditor.pointer = null;
  availabilityEditor.note = "";
  renderAvailabilityCalendarEditor({ focusIso: selection.start });
  refreshDirtyUi();
  announce(status ? `Calendario actualizado: ${ADMIN_AVAILABILITY_STATUS_LABELS.get(status) ?? status}.` : "Estado quitado de la selección.");
}

function shiftAvailabilityEditorMonth(delta) {
  availabilityEditor.month = adminAvailabilityShiftMonth(availabilityEditor.month || adminAvailabilityNowIso().slice(0, 7), delta);
  clearAvailabilityEditorSelection();
  renderAvailabilityCalendarEditor({ focusMonth: String(delta) });
}

function handleAvailabilityEditorClick(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const monthButton = target.closest("[data-availability-month]");
  if (monthButton) {
    shiftAvailabilityEditorMonth(Number(monthButton.dataset.availabilityMonth));
    return;
  }
  const applyButton = target.closest("[data-availability-apply]");
  if (applyButton) {
    applyAvailabilityEditorStatus(applyButton.dataset.availabilityApply);
    return;
  }
  if (target.closest("[data-availability-clear]")) {
    applyAvailabilityEditorStatus("");
    return;
  }
  if (target.closest("[data-availability-deselect]")) {
    const focusIso = availabilityEditor.start;
    clearAvailabilityEditorSelection();
    renderAvailabilityCalendarEditor({ focusIso });
    announce("Selección limpia. Podés iniciar otro tramo.");
    return;
  }
  const day = target.closest("[data-availability-day]");
  if (day && event.detail === 0) selectAvailabilityEditorDay(day.dataset.availabilityDay);
}

function handleAvailabilityEditorKeydown(event) {
  const day = event.target instanceof Element ? event.target.closest("[data-availability-day]") : null;
  if (!day) return;
  const shifts = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  const shift = shifts[event.key];
  if (!shift) return;
  const iso = day.dataset.availabilityDay;
  const next = adminAvailabilityAddDays(iso, shift);
  if (!next) return;
  event.preventDefault();
  if (next.slice(0, 7) !== availabilityEditor.month) {
    availabilityEditor.month = next.slice(0, 7);
    clearAvailabilityEditorSelection();
  }
  renderAvailabilityCalendarEditor({ focusIso: next });
}

function handleAvailabilityEditorInput(event) {
  const input = event.target instanceof Element ? event.target.closest("#availability-editor-note") : null;
  if (input) availabilityEditor.note = input.value;
}

function handleAvailabilityEditorPointerDown(event) {
  const day = event.target instanceof Element ? event.target.closest("[data-availability-day]") : null;
  if (!day || event.button !== 0) return;
  availabilityEditor.pointer = {
    pointerId: event.pointerId,
    iso: day.dataset.availabilityDay,
    x: event.clientX,
    y: event.clientY,
    dragging: false,
  };
}

function handleAvailabilityEditorPointerMove(event) {
  const pointer = availabilityEditor.pointer;
  if (!pointer || pointer.pointerId !== event.pointerId) return;
  if (!pointer.dragging) {
    if (Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6) return;
    pointer.dragging = true;
    availabilityEditor.anchorActive = false;
    availabilityEditor.editingEndpoint = "";
    availabilityEditor.anchor = "";
    availabilityEditor.note = "";
    availabilityEditor.start = pointer.iso;
    availabilityEditor.end = pointer.iso;
  }
  const hit = document.elementFromPoint(event.clientX, event.clientY);
  const target = hit instanceof Element ? hit.closest("[data-availability-day]") : null;
  const iso = target?.dataset.availabilityDay;
  if (!iso) return;
  availabilityEditor.start = pointer.iso <= iso ? pointer.iso : iso;
  availabilityEditor.end = pointer.iso <= iso ? iso : pointer.iso;
  renderAvailabilityCalendarEditor({ focusIso: iso });
}

function handleAvailabilityEditorPointerUp(event) {
  const pointer = availabilityEditor.pointer;
  if (!pointer || pointer.pointerId !== event.pointerId) return;
  availabilityEditor.pointer = null;
  if (pointer.dragging) {
    availabilityEditor.anchorActive = false;
    availabilityEditor.editingEndpoint = "";
    availabilityEditor.anchor = "";
    syncAvailabilityEditorNote();
    renderAvailabilityCalendarEditor({ focusIso: availabilityEditor.end });
    return;
  }
  selectAvailabilityEditorDay(pointer.iso);
}

function handleAvailabilityEditorPointerCancel(event) {
  if (availabilityEditor.pointer?.pointerId !== event.pointerId) return;
  availabilityEditor.pointer = null;
}

function applySelectValue(control, value) {
  const expected = value == null ? "" : String(value);
  for (const option of [...control.options]) {
    if (option.dataset.modelFallback === "true") option.remove();
  }
  let matched = false;
  for (const option of control.options) {
    const selected = option.value === expected;
    option.selected = selected;
    if (selected) matched = true;
  }
  if (!matched) {
    const fallback = el("option", {
      value: expected,
      text: expected ? `Opción guardada no disponible (${expected})` : "Elegí una opción",
      disabled: true,
      dataset: { modelFallback: "true" },
    });
    fallback.selected = true;
    control.append(fallback);
  }
}

function hydrateModelFields() {
  for (const control of $$("#content-form [data-model]")) {
    const value = getAt(state.content, control.dataset.model);
    if (control.type === "checkbox") control.checked = Boolean(value);
    else if (control.tagName === "SELECT") applySelectValue(control, value);
    else control.value = value == null ? "" : String(value);
    control.removeAttribute("aria-invalid");
  }
  syncConditionalFields();
  renderAvailabilityCalendarEditor();
}

function syncConditionalFields() {
  const priceOn = state.content?.hero?.priceVisible === true;
  for (const field of $$('#content-form [data-field-group="price"]')) {
    field.classList.toggle("is-disabled", !priceOn);
    for (const control of $$("[data-model]", field)) control.disabled = !priceOn;
  }
}

function buildPanels() {
  installAvailabilityEditorStyles();
  refreshPhotoCategoryOptions();
  const contentPanel = $("#panel-contenido");
  setChildren(
    contentPanel,
    panelSection("Marca", "El nombre y la bajada que aparecen en la portada, el menú y el pie.", [
      fieldGrid([
        makeField({ label: "Nombre de la casa", path: "brand.name", maxlength: LIMITS.brandName, required: true }),
        makeField({ label: "Bajada de marca", path: "brand.tagline", maxlength: LIMITS.tagline, placeholder: "Ej.: Alquiler temporario" }),
      ]),
    ]),
    panelSection("Portada", "El primer pantallazo de la landing: título, zona, presentación y precio opcional.", [
      fieldGrid([
        makeField({ label: "Título principal", path: "hero.title", maxlength: LIMITS.heroTitle, required: true, wide: true }),
        makeField({ label: "Zona o barrio", path: "hero.zone", maxlength: LIMITS.zone, required: true, placeholder: "Ej.: Barrio residencial · Argentina" }),
        makeField({ label: "Resumen de portada", path: "hero.description", type: "textarea", rows: 3, maxlength: LIMITS.heroDescription, wide: true, hint: "Dos o tres líneas que inviten a entrar. Podés seguir con más detalle en “La casa”." }),
        makeCheckbox({ label: "Mostrar precio en la portada", description: "Dejalo desactivado si preferís consultar tarifas por WhatsApp.", path: "hero.priceVisible", wide: true }),
        makeField({ label: "Precio", path: "hero.priceAmount", maxlength: LIMITS.priceAmount, placeholder: "Ej.: Desde $ 120.000", group: "price" }),
        makeField({ label: "Período", path: "hero.pricePeriod", maxlength: LIMITS.pricePeriod, placeholder: "Ej.: por noche", group: "price" }),
        makeField({ label: "Nota del precio", path: "hero.priceNote", maxlength: LIMITS.priceNote, placeholder: "Ej.: Mínimo 2 noches", group: "price" }),
      ]),
    ]),
    el("div", { class: "panel-section" }, createRepeater("facts")),
    panelSection("La casa", "Una presentación más amplia, con el tono y la personalidad del alojamiento.", [
      fieldGrid([
        makeField({ label: "Título de presentación", path: "about.title", maxlength: LIMITS.aboutTitle, required: true, wide: true }),
        makeField({ label: "Descripción general", path: "about.body", type: "textarea", rows: 7, maxlength: LIMITS.aboutBody, required: true, wide: true, hint: "Separá los párrafos con una línea en blanco." }),
      ]),
    ]),
  );

  const galleryPanel = $("#panel-galeria");
  setChildren(
    galleryPanel,
    panelSection("Textos de la galería", "El título y la bajada que introducen el carrusel.", [
      fieldGrid([
        makeField({ label: "Título de galería", path: "gallery.title", maxlength: LIMITS.galleryTitle, required: true, wide: true }),
        makeField({ label: "Introducción de galería", path: "gallery.intro", type: "textarea", rows: 3, maxlength: LIMITS.galleryIntro, wide: true }),
      ]),
    ]),
    panelSection("Portada", "Es la primera foto de la landing y se gestiona aparte de la galería. Podés editarla, recortarla o subir una nueva.", [
      el("div", { id: "cover-manager", class: "cover-manager", "aria-live": "polite" }),
    ]),
    panelSection("Fotos de la galería", "Estas fotos alimentan el carrusel y sus filtros. La portada no se mezcla con ellas. Para sumar un ambiente nuevo, elegí “+ Nueva categoría…” dentro del formulario de una foto.", [
      el(
        "div",
        { class: "photo-manager" },
        el(
          "div",
          { class: "photo-manager__head" },
          el(
            "p",
            { class: "photo-manager__meta" },
            el("strong", { id: "photo-count", text: "0 fotos" }),
            el("span", { text: "Reordená dentro de la galería. Usá “Usar como portada” para destacar una foto arriba." }),
          ),
          el(
            "button",
            { id: "add-photo-button", class: "button button--accent button--sm", type: "button" },
            icon("plus", { size: 16 }),
            "Agregar foto a la galería",
          ),
        ),
        el("div", { id: "photo-list", class: "photo-list", "aria-live": "polite" }),
      ),
    ]),
  );

  const equipmentPanel = $("#panel-equipamiento");
  const repeaters = ["airConditioners", "bathrooms", "heating", "kitchen", "extras"].map(createRepeater);
  setChildren(
    equipmentPanel,
    panelSection("Textos de equipamiento", "El encabezado de la sección oscura de equipamiento.", [
      fieldGrid([
        makeField({ label: "Título de equipamiento", path: "equipment.title", maxlength: LIMITS.equipmentTitle, required: true, wide: true }),
        makeField({ label: "Introducción de equipamiento", path: "equipment.intro", type: "textarea", rows: 3, maxlength: LIMITS.equipmentIntro, wide: true }),
      ]),
    ]),
    el("div", { class: "panel-section" }, ...repeaters),
  );

  const locationPanel = $("#panel-ubicacion");
  setChildren(
    locationPanel,
    panelSection("Ubicación y mapa", "Pegá una sola cosa: el enlace de Google Maps, coordenadas o el código iframe. El sistema arma la vista embebida cuando es posible y el botón para abrir en Google Maps.", [
      fieldGrid([
        makeField({ label: "Título de ubicación", path: "location.title", maxlength: LIMITS.locationTitle, required: true, wide: true }),
        makeField({ label: "Introducción de ubicación", path: "location.intro", type: "textarea", rows: 3, maxlength: LIMITS.locationIntro, wide: true }),
        makeField({
          label: "Ubicación en Google Maps",
          path: "location.mapInput",
          type: "textarea",
          rows: 3,
          maxlength: 8192,
          wide: true,
          placeholder: "Pegá un enlace de Google Maps o el iframe completo…",
          hint: "Acepta enlaces de google.com/maps, maps.google.com, maps.app.goo.gl, coordenadas (ej.: -31.4201, -64.1888), direcciones o el iframe completo. Solo dominios oficiales de Google Maps por HTTPS.",
        }),
        makeField({
          label: "Origen de la casa para rutas (opcional)",
          path: "location.routeOrigin",
          maxlength: LIMITS.routeOrigin,
          wide: true,
          placeholder: "Ej.: Av. Siempre Viva 123, Córdoba",
          hint: "Dirección, barrio o coordenadas desde donde salen las rutas de los puntos de cercanía. Si lo cargás, podés escribir solo el destino en cada punto y armamos el enlace dir. No uses un enlace corto como origen.",
        }),
      ]),
      el(
        "div",
        { class: "repeater__empty", id: "location-reference" },
        el(
          "p",
          {},
          el("strong", { text: "Enlace de referencia: " }),
          el("a", {
            href: REFERENCE_MAP_URL,
            target: "_blank",
            rel: "noopener noreferrer",
            id: "location-reference-link",
            text: "Ver ubicación en Google Maps",
          }),
          el("span", { text: " (maps.app.goo.gl)." }),
        ),
        el("p", {
          text: "El enlace corto no expone coordenadas exactas en este panel. Usalo como referencia para verificar la ubicación y los puntos de cercanía antes de publicar.",
        }),
        el(
          "button",
          { class: "button button--outline button--sm", type: "button", id: "apply-location-reference" },
          icon("external", { size: 16 }),
          "Usar esta referencia en el mapa",
        ),
      ),
    ]),
    el("div", { class: "panel-section" }, createRepeater("nearby")),
    panelSection("Contacto directo", "Estos datos alimentan la tarjeta de contacto, los botones de llamada y el acceso flotante de WhatsApp.", [
      fieldGrid([
        makeField({ label: "Título de contacto", path: "contact.title", maxlength: LIMITS.contactTitle, required: true, wide: true }),
        makeField({ label: "Introducción de contacto", path: "contact.intro", type: "textarea", rows: 3, maxlength: LIMITS.contactIntro, wide: true }),
        makeField({ label: "Teléfono para mostrar", path: "contact.phone", type: "tel", maxlength: LIMITS.phone, placeholder: "Ej.: +54 9 11 5555 0100", hint: "Acepta números, espacios, paréntesis, guiones y +. Se usa para el botón de llamada y de copiar." }),
        makeField({ label: "WhatsApp (código de país + número)", path: "contact.whatsapp", type: "tel", maxlength: 32, placeholder: "Ej.: 5491155550100", hint: "Podés escribirlo con +, espacios o guiones. Es intencional que se guarde solo con dígitos: wa.me no acepta +, espacios, guiones ni 0 inicial. El enlace y el mensaje prearmado se arman automáticamente." }),
        makeField({ label: "Mensaje prearmado de WhatsApp", path: "contact.whatsappMessage", type: "textarea", rows: 3, maxlength: LIMITS.whatsappMessage, wide: true, hint: "Es el texto que aparece listo para enviar cuando alguien toca “Consultar por WhatsApp”." }),
      ]),
    ]),
  );

  const videosPanel = $("#panel-videos");
  setChildren(videosPanel, el("div", { class: "panel-section" }, createRepeater("videos")));

  const reviewsPanel = $("#panel-resenas");
  setChildren(reviewsPanel, ...buildReviewsPanel());

  const availabilityPanel = $("#panel-disponibilidad");
  setChildren(
    availabilityPanel,
    panelSection("Visibilidad y tarifas", "El interruptor general decide si aparece toda la sección. El calendario se publica además con su propio interruptor; si lo ocultás, los precios cargados pueden seguir visibles.", [
      fieldGrid([
        makeCheckbox({
          label: "Mostrar disponibilidad y precios en la landing",
          description: "La información es orientativa y se actualiza manualmente. No procesa reservas.",
          path: "availability.enabled",
          wide: true,
        }),
        makeCheckbox({
          label: "Publicar calendario en la landing",
          description: "Muestra el calendario mensual con los estados del editor. Si lo desactivás, el calendario se oculta.",
          path: "availability.published",
          wide: true,
        }),
      ]),
    ]),
    el("div", { class: "panel-section" }, el("div", { id: "availability-editor", class: "availability-editor" })),
    el("div", { class: "panel-section" }, createRepeater("prices")),
  );
}

function buildReviewsPanel() {
  const ratingSelect = el(
    "select",
    { id: "review-rating", class: "field__control" },
    ...[5, 4, 3, 2, 1].map((value) => el("option", { value: String(value), text: `${value} ${value === 1 ? "estrella" : "estrellas"}` })),
  );
  return [
    panelSection("Visibilidad de reseñas", "Cuando el interruptor está activo, la landing muestra las reseñas aprobadas y el formulario para enviar una nueva. Las reseñas nuevas siempre quedan pendientes de moderación.", [
      fieldGrid([
        makeCheckbox({
          label: "Mostrar reseñas en la landing",
          description: "Si lo desactivás, la sección y el formulario dejan de mostrarse. Las reseñas guardadas no se borran.",
          path: "reviews.enabled",
          wide: true,
        }),
        makeCheckbox({
          label: "Permitir fotos en las reseñas",
          description: "Habilita hasta 3 fotos opcionales (JPEG, PNG o WebP, máximo 1,5 MB cada una) en el formulario público. Si lo desactivás, se oculta el selector de fotos; las fotos ya aprobadas siguen visibles.",
          path: "reviews.photosEnabled",
          wide: true,
        }),
      ]),
    ]),
    panelSection("Moderación de reseñas", "Aprobá, editá, ocultá o eliminá reseñas. Las pendientes y ocultas no son visibles en la landing.", [
      el(
        "div",
        { class: "review-admin-toolbar" },
        el("p", { id: "review-summary", class: "field__hint", "aria-live": "polite", text: "Cargando reseñas…" }),
        el(
          "button",
          { id: "review-add-button", class: "button button--outline button--sm", type: "button" },
          icon("plus", { size: 16 }),
          "Agregar reseña manual",
        ),
      ),
      el("div", { id: "review-admin-message", class: "form-message", role: "status", hidden: true }),
      el("div", { id: "review-list", class: "review-admin-list", "aria-live": "polite" }),
      el(
        "div",
        { id: "review-form", class: "review-admin-form", role: "group", "aria-labelledby": "review-form-title", hidden: true },
        el("h3", { id: "review-form-title", class: "repeater__title", text: "Agregar reseña manual" }),
        el(
          "div",
          { class: "field-grid" },
          el(
            "div",
            { class: "field" },
            el("label", { class: "field__label", for: "review-name", text: "Nombre" }),
            el("input", { id: "review-name", class: "field__control", type: "text", maxlength: String(REVIEW_LIMITS.nameMax), autocomplete: "off", required: true }),
          ),
          el(
            "div",
            { class: "field" },
            el("label", { class: "field__label", for: "review-rating", text: "Calificación" }),
            ratingSelect,
          ),
          el(
            "div",
            { class: "field field--wide" },
            el("label", { class: "field__label", for: "review-comment", text: "Comentario" }),
            el("textarea", {
              id: "review-comment",
              class: "field__control",
              rows: "4",
              maxlength: String(REVIEW_LIMITS.commentMax),
              required: true,
            }),
          ),
          el("p", { id: "review-form-message", class: "form-message field--wide", role: "alert", hidden: true }),
          el(
            "div",
            { class: "review-admin-form__actions field--wide" },
            el("button", { id: "review-submit", class: "button button--accent button--sm", type: "button" }, icon("save", { size: 16 }), "Guardar reseña"),
            el("button", { id: "review-cancel", class: "button button--ghost button--sm", type: "button", text: "Cancelar" }),
          ),
        ),
      ),
    ]),
  ];
}

/* ---------- Pestañas y estado de guardado ---------- */

function activateTab(tab, { focus = false, scroll = true } = {}) {
  if (!TABS.includes(tab)) return;
  state.tab = tab;
  for (const button of $$(".admin-tab")) {
    const selected = button.dataset.tab === tab;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  }
  for (const panel of $$(".tab-panel")) panel.hidden = panel.id !== `panel-${tab}`;
  const copy = TAB_COPY[tab];
  $("#panel-title").textContent = copy.title;
  $("#panel-intro").textContent = copy.intro;
  const toast = $("#toast");
  if (toast) toast.hidden = true;
  if (scroll) window.scrollTo({ top: 0, behavior: "auto" });
}

function isDirty() {
  return state.baseline === null || JSON.stringify(state.content) !== state.baseline;
}

function refreshDirtyUi() {
  const dirty = isDirty();
  const label = $("#save-status-text");
  const saveButton = $("#save-button");
  const discard = $("#discard-button");
  const bar = $(".save-bar");
  let text = "Todo guardado.";
  if (state.contentBusy) text = "Guardando cambios…";
  else if (!state.hasRemoteContent && !state.demo) text = "Contenido inicial de ejemplo: guardalo para publicarlo.";
  else if (dirty) text = state.demo ? "Cambios sin guardar." : "Hay cambios sin guardar.";
  else if (state.demo) text = "Todo guardado en esta vista.";
  if (label) label.textContent = text;
  if (bar) {
    bar.dataset.dirty = String(dirty);
    bar.dataset.busy = String(state.contentBusy);
  }
  if (saveButton) {
    saveButton.disabled = state.contentBusy || !dirty;
    saveButton.setAttribute("aria-busy", String(state.contentBusy));
  }
  if (discard) {
    discard.hidden = !(dirty && state.hasRemoteContent);
    discard.disabled = state.contentBusy;
  }
}

function setContentBusy(busy) {
  state.contentBusy = busy;
  const save = $("#save-button");
  if (save) save.textContent = busy ? "Guardando…" : "Guardar cambios";
  const form = $("#content-form");
  if (form) {
    form.inert = busy;
    form.setAttribute("aria-busy", String(busy));
  }
  refreshDirtyUi();
}

function showFormMessage(message, tone = "error") {
  const box = $("#form-message");
  box.dataset.tone = tone;
  box.textContent = message;
  box.hidden = false;
}

function hideFormMessage() {
  const box = $("#form-message");
  box.hidden = true;
  box.textContent = "";
}

function findModelControl(path) {
  return $$("#content-form [data-model]").find((control) => control.dataset.model === path) ?? null;
}

function markValidationErrors(errors) {
  for (const control of $$('#content-form [aria-invalid="true"]')) control.removeAttribute("aria-invalid");
  for (const error of errors) {
    const control = findModelControl(error.path);
    if (control) control.setAttribute("aria-invalid", "true");
  }
  const first = errors[0];
  if (!first) return;
  activateTab(tabForPath(first.path));
  showFormMessage(
    `${first.message}${errors.length > 1 ? ` Hay ${errors.length - 1} ${errors.length - 1 === 1 ? "campo más" : "campos más"} por revisar.` : ""}`,
    "error",
  );
  announce(first.message, { tone: "error", timeout: 6000 });
  window.requestAnimationFrame(() => {
    const target = findModelControl(first.path);
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    focusWithoutScroll(target);
  });
}

function handleModelInput(event) {
  if (state.contentBusy) return;
  const control = event.target instanceof Element ? event.target.closest("[data-model]") : null;
  if (!control || control.disabled) return;
  let value;
  if (control.type === "checkbox") value = control.checked;
  else if (control.type === "number") value = control.value === "" ? 0 : Number(control.value);
  else value = control.value;
  setAt(state.content, control.dataset.model, value);
  if (control.dataset.model === "hero.priceVisible") syncConditionalFields();
  control.removeAttribute("aria-invalid");
  hideFormMessage();
  refreshDirtyUi();
}

/* ---------- Carga de datos y sesión ---------- */

async function fetchWorkspaceData() {
  const [contentResult, photosResult] = await Promise.all([
    state.client.from("site_content").select("content,version").eq("id", 1).maybeSingle(),
    state.client
      .from("photos")
      .select("id,storage_path,category,title,description,sort_order,created_at")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);
  if (contentResult.error || photosResult.error) {
    throw Object.assign(new Error("No se pudo cargar el panel."), { code: "data" });
  }
  return {
    contentRow: contentResult.data,
    photos: sortPhotos(
      (photosResult.data ?? []).map((row) => normalizePhotoRow(row)).filter(Boolean),
    ),
  };
}

function applyWorkspaceData({ contentRow, photos }) {
  if (contentRow) {
    state.content = contentForAdmin(contentRow.content);
    state.version = Number(contentRow.version) || 1;
    state.hasRemoteContent = true;
    state.baseline = JSON.stringify(state.content);
  } else {
    state.content = contentForAdmin(JSON.parse(JSON.stringify(demoContent)));
    applyDemoLocationDefaults(state.content);
    state.version = 0;
    state.hasRemoteContent = false;
    state.baseline = null;
  }
  // El modo demo se decide por configuración del build, no por un flag
  // guardado en site_content. Limpiarlo evita bloquear el WhatsApp real.
  if (state.content.meta && typeof state.content.meta === "object") state.content.meta.isDemo = false;
  if (state.hasRemoteContent) state.baseline = JSON.stringify(state.content);
  state.photos = sortPhotos(photos);
  state.tab = "contenido";
  resetAvailabilityEditor();
  applyBrandLabels();
  renderAllRepeaters();
  hydrateModelFields();
  renderPhotoManager();
  activateTab("contenido", { scroll: false });
  hideFormMessage();
  refreshDirtyUi();
  void loadAdminReviews();
}

async function reloadWorkspaceFromServer() {
  const data = await fetchWorkspaceData();
  applyWorkspaceData(data);
}

async function enterWorkspace(session) {
  if (state.workspaceActive || state.enteringWorkspace) return;
  state.enteringWorkspace = true;
  try {
    const { data: isOwner, error: ownerError } = await state.client.rpc("is_casa_owner");
    if (ownerError) {
      showView("login");
      showLoginError("No pudimos verificar tu acceso con Supabase. Revisá tu conexión y volvé a intentar.");
      return;
    }
    if (isOwner !== true) {
      await state.client.auth.signOut().catch(() => {});
      state.workspaceActive = false;
      showView("login");
      showLoginError("Esta cuenta no tiene acceso al panel del propietario.");
      return;
    }
    const data = await fetchWorkspaceData();
    state.userEmail = session?.user?.email ?? "";
    state.workspaceActive = true;
    applyWorkspaceData(data);
    showView("workspace");
  } catch {
    state.workspaceActive = false;
    showView("login");
    showLoginError("No pudimos cargar el panel. Revisá tu conexión y que la migración SQL esté aplicada.");
  } finally {
    state.enteringWorkspace = false;
  }
}

function showView(name) {
  const views = {
    setup: $("#setup-view"),
    login: $("#login-view"),
    workspace: $("#workspace"),
    fatal: $("#admin-fatal"),
  };
  for (const [key, view] of Object.entries(views)) view.hidden = key !== name;
  $("#admin-loader").hidden = true;
  document.body.dataset.view = name;
  window.scrollTo({ top: 0, behavior: "auto" });
}

function mapAuthError(error) {
  const code = String(error?.code ?? "");
  const status = Number(error?.status ?? 0);
  const message = String(error?.message ?? "").toLowerCase();
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos. Revisalos e intentá de nuevo.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Tu correo todavía no está confirmado en Supabase.";
  }
  if (status === 429 || message.includes("rate limit")) {
    return "Demasiados intentos seguidos. Esperá unos minutos antes de volver a probar.";
  }
  if (message.includes("fetch") || message.includes("network")) {
    return "No pudimos conectar con Supabase. Revisá tu conexión.";
  }
  return "No pudimos iniciar sesión. Intentá nuevamente.";
}

function showLoginError(message) {
  const box = $("#login-error");
  if (!message) {
    box.hidden = true;
    box.textContent = "";
    return;
  }
  box.textContent = message;
  box.hidden = false;
}

function setLoginBusy(busy) {
  state.loginBusy = busy;
  const button = $("#login-submit");
  button.disabled = busy;
  button.setAttribute("aria-busy", String(busy));
  button.textContent = busy ? "Ingresando…" : "Ingresar al panel";
  $("#login-email").disabled = busy;
  $("#login-password").disabled = busy;
  $("#toggle-password").disabled = busy;
}

async function handleLogin(event) {
  event.preventDefault();
  if (state.loginBusy) return;
  showLoginError("");
  const email = $("#login-email").value.trim();
  const password = $("#login-password").value;
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    showLoginError("Ingresá un correo electrónico válido.");
    $("#login-email").focus();
    return;
  }
  if (!password) {
    showLoginError("Ingresá tu contraseña.");
    $("#login-password").focus();
    return;
  }
  setLoginBusy(true);
  try {
    const { data, error } = await state.client.auth.signInWithPassword({ email, password });
    if (error) {
      showLoginError(mapAuthError(error));
      return;
    }
    $("#login-password").value = "";
    await enterWorkspace(data.session);
  } catch {
    showLoginError("No pudimos conectar con Supabase. Revisá tu conexión.");
  } finally {
    setLoginBusy(false);
  }
}

function cleanupDemoUrls() {
  for (const url of demoBlobUrls) URL.revokeObjectURL(url);
  demoBlobUrls.clear();
}

function handleSignedOut() {
  state.workspaceActive = false;
  state.content = null;
  state.baseline = null;
  state.hasRemoteContent = false;
  state.version = 0;
  state.photos = [];
  state.demo = false;
  cleanupDemoUrls();
  $("#demo-ribbon").hidden = true;
  showView("login");
}

async function handleLogout() {
  if (isDirty() && !window.confirm("Hay cambios sin guardar. ¿Querés salir y descartarlos?")) return;
  if (state.demo) {
    window.location.href = new URL("./admin.html", window.location.href).href;
    return;
  }
  try {
    await state.client.auth.signOut();
  } finally {
    if (state.workspaceActive) handleSignedOut();
  }
}

async function startDemoWorkspace() {
  state.demo = true;
  state.client = null;
  state.content = contentForAdmin(JSON.parse(JSON.stringify(demoContent)));
  applyDemoLocationDefaults(state.content);
  state.version = 0;
  state.baseline = JSON.stringify(state.content);
  state.hasRemoteContent = true;
  state.photos = sortPhotos(
    JSON.parse(JSON.stringify(demoPhotos))
      .map((row) => normalizePhotoRow(row))
      .filter(Boolean),
  );
  state.workspaceActive = true;
  $("#demo-ribbon").hidden = false;
  resetAvailabilityEditor();
  applyBrandLabels();
  renderAllRepeaters();
  hydrateModelFields();
  renderPhotoManager();
  activateTab("contenido", { scroll: false });
  hideFormMessage();
  refreshDirtyUi();
  showView("workspace");
  void loadAdminReviews();
}

/* ---------- Guardar contenido ---------- */

async function handleSaveContent(event) {
  event?.preventDefault();
  if (state.contentBusy) return;
  const errors = validateContent(state.content);
  if (errors.length) {
    markValidationErrors(errors);
    return;
  }
  const payload = prepareContentForSave(state.content);
  if (!state.demo) payload.meta.isDemo = false;
  if (new TextEncoder().encode(JSON.stringify(payload)).length > CONTENT_MAX_BYTES) {
    const message = "El contenido es demasiado extenso para guardarlo. Acortá algunos textos o reducí la cantidad de elementos.";
    showFormMessage(message, "error");
    announce(message, { tone: "error", timeout: 6000 });
    return;
  }
  hideFormMessage();
  setContentBusy(true);
  try {
    if (state.demo) {
      await wait(220);
      state.content = contentForAdmin(payload);
      state.baseline = JSON.stringify(state.content);
      state.version += 1;
      hydrateModelFields();
      refreshDirtyUi();
      announce("Cambios de demostración aplicados solo en esta pestaña.", { timeout: 4500 });
    } else {
      const { data, error } = await state.client.rpc("save_site_content", {
        p_content: payload,
        p_expected_version: state.version,
      });
      if (error) throw error;
      const saved = Array.isArray(data) ? data[0] : data;
      if (!saved || !Number.isInteger(Number(saved.version))) {
        throw Object.assign(new Error("Respuesta inesperada"), { code: "unexpected" });
      }
      state.content = contentForAdmin(saved.content ?? payload);
      if (state.content.meta && typeof state.content.meta === "object") state.content.meta.isDemo = false;
      state.version = Number(saved.version);
      state.baseline = JSON.stringify(state.content);
      state.hasRemoteContent = true;
      hydrateModelFields();
      refreshDirtyUi();
      announce("Cambios guardados. La landing ya los muestra al recargar.", { timeout: 4500 });
    }
  } catch (error) {
    const messageText = String(error?.message ?? "");
    const code = String(error?.code ?? "");
    if (code === "version_conflict" || messageText.includes("version_conflict")) {
      const reload = window.confirm(
        "Otra sesión guardó cambios más recientes. Para no pisarlos, recargá los datos actuales. ¿Recargar ahora? Se perderán tus cambios locales.",
      );
      if (reload) {
        try {
          await reloadWorkspaceFromServer();
          announce("Datos recargados desde Supabase.", { timeout: 4500 });
        } catch {
          showFormMessage("No pudimos recargar los datos. Revisá tu conexión y volvé a intentar.", "error");
        }
      } else {
        showFormMessage("Hay una versión más nueva guardada. Recargá los datos antes de volver a guardar.", "error");
      }
    } else if (code === "42501" || messageText.includes("not_authorized")) {
      const message = "Tu sesión no tiene permiso para guardar. Volvé a iniciar sesión con la cuenta del propietario.";
      showFormMessage(message, "error");
      announce(message, { tone: "error", timeout: 6500 });
    } else if (code === "22001" || messageText.includes("content_too_large")) {
      const message = "El contenido es demasiado extenso para guardarlo. Acortá algunos textos o reducí la cantidad de elementos.";
      showFormMessage(message, "error");
      announce(message, { tone: "error", timeout: 6500 });
    } else {
      const message = "No pudimos guardar los cambios. Revisá tu conexión e intentá nuevamente. Tus cambios siguen en este formulario.";
      showFormMessage(message, "error");
      announce(message, { tone: "error", timeout: 6500 });
    }
  } finally {
    setContentBusy(false);
  }
}

function handleDiscard() {
  if (!state.hasRemoteContent || state.baseline === null) return;
  if (!window.confirm("¿Descartar los cambios que todavía no guardaste?")) return;
  state.content = contentForAdmin(JSON.parse(state.baseline));
  resetAvailabilityEditor();
  renderAllRepeaters();
  hydrateModelFields();
  hideFormMessage();
  refreshDirtyUi();
  announce("Cambios descartados.", { timeout: 3000 });
}

async function handleListAction(button) {
  if (state.contentBusy) return;
  const action = button.dataset.listAction;
  const key = button.dataset.list;
  const config = REPEATERS[key];
  if (!config) return;
  const list = getAt(state.content, config.path);
  if (!Array.isArray(list)) return;

  if (action === "add-suggestions") {
    if (key !== "nearby") return;
    const added = addNearbyDraftSuggestions(list);
    if (!added) {
      announce("Las sugerencias base ya están cargadas o alcanzaste el máximo de lugares.", { timeout: 3800 });
      return;
    }
    renderRepeater(key);
    hydrateModelFields();
    refreshDirtyUi();
    announce(`${added} ${added === 1 ? "fila agregada" : "filas agregadas"} como borradores para verificar. Completá nombres y distancias reales antes de publicar.`, {
      timeout: 5200,
    });
    return;
  }

  if (action === "add-item") {
    if (list.length >= LIMITS.maxListItems) {
      announce(`Llegaste al máximo de ${LIMITS.maxListItems} elementos en esta lista.`, { tone: "error" });
      return;
    }
    list.push(config.create());
    renderRepeater(key);
    hydrateModelFields();
    refreshDirtyUi();
    window.requestAnimationFrame(() => {
      const selector = `[data-list-container="${key}"] .repeater__item:last-child [data-model]`;
      const first = $(selector);
      if (first) {
        first.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
        focusWithoutScroll(first);
      }
    });
    return;
  }

  const index = Number(button.dataset.index);
  if (!Number.isInteger(index) || index < 0 || index >= list.length) return;
  if (action === "remove-item") {
    list.splice(index, 1);
    renderRepeater(key);
    hydrateModelFields();
    refreshDirtyUi();
    const addButton = $(`[data-list-action="add-item"][data-list="${key}"]`);
    if (addButton) focusWithoutScroll(addButton);
    return;
  }
  if (action === "move-item") {
    const direction = Number(button.dataset.dir);
    const target = index + direction;
    if (![1, -1].includes(direction) || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    renderRepeater(key);
    hydrateModelFields();
    refreshDirtyUi();
    const moved = await waitForUi();
    if (!moved) return;
    const nextButton = $(`[data-list-action="move-item"][data-list="${key}"][data-index="${target}"][data-dir="${direction}"]`);
    if (nextButton) focusWithoutScroll(nextButton);
  }
}

/* ---------- Moderación de reseñas ---------- */

function sortReviewsForAdmin(list) {
  const order = { pending: 0, approved: 1, hidden: 2 };
  return list.slice().sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || String(b.created_at).localeCompare(String(a.created_at)));
}

function formatAdminReviewDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "short", year: "numeric" }).format(date);
  } catch {
    return "";
  }
}

function reviewLoadErrorMessage(error) {
  const code = String(error?.code ?? "");
  const message = String(error?.message ?? "").toLowerCase();
  if (code === "42703" || message.includes("photo_paths")) {
    return "No pudimos cargar las reseñas con fotos. Aplicá la migración 202612200004_review_photos.sql en Supabase y recargá el panel.";
  }
  if (
    code === "42P01" ||
    code === "PGRST205" ||
    message.includes("schema cache") ||
    (message.includes("reviews") && (message.includes("does not exist") || message.includes("not found") || message.includes("could not find")))
  ) {
    return "No pudimos cargar las reseñas. Aplicá la migración 202612200003_reviews.sql en Supabase y recargá el panel.";
  }
  return "No pudimos cargar las reseñas. Revisá tu conexión e intentá de nuevo.";
}

async function attachAdminReviewPhotoUrls(rows) {
  const withPaths = rows.map((row) => {
    const paths = Array.isArray(row.photo_paths) ? row.photo_paths : [];
    return {
      ...row,
      photo_paths: paths,
      photo_previews: paths.map((path) => ({ path, url: "" })),
    };
  });
  if (state.demo) return withPaths;
  const paths = [...new Set(withPaths.flatMap((row) => row.photo_paths))];
  if (!paths.length) return withPaths;
  const urls = new Map();
  try {
    const { data, error } = await state.client.storage.from(REVIEW_PHOTOS_BUCKET).createSignedUrls(paths, 3600);
    if (error) throw error;
    for (const item of data ?? []) {
      const url = safeReviewPhotoSignedUrl(item?.signedUrl ?? item?.signedURL, state.config.supabaseUrl);
      if (item?.path && url) urls.set(item.path, url);
    }
  } catch {
    // La reseña sigue siendo moderable aunque falle la vista previa de sus fotos.
  }
  return withPaths.map((row) => ({
    ...row,
    photo_previews: row.photo_paths.map((path) => ({ path, url: urls.get(path) ?? "" })),
  }));
}

async function loadAdminReviews() {
  if (!state.workspaceActive) return;
  state.reviewsBusy = true;
  state.reviewsError = "";
  state.reviews = [];
  renderReviewAdmin();
  try {
    if (state.demo) {
      await wait(150);
      const demoRows = DEMO_REVIEWS.map((review) => ({ ...review, photo_paths: [] }));
      state.reviews = sortReviewsForAdmin(await attachAdminReviewPhotoUrls(demoRows));
    } else {
      const { data, error } = await state.client.from("reviews").select(REVIEW_COLUMNS).order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []).map((row) => normalizeReviewRow(row)).filter(Boolean);
      state.reviews = sortReviewsForAdmin(await attachAdminReviewPhotoUrls(rows));
    }
  } catch (error) {
    state.reviews = [];
    state.reviewsError = reviewLoadErrorMessage(error);
  } finally {
    state.reviewsBusy = false;
    renderReviewAdmin();
  }
}

function reviewActionButton(action, reviewId, label, iconName = "") {
  return el(
    "button",
    {
      class: `button button--outline button--sm ${action === "delete" ? "review-admin-card__delete" : ""}`,
      type: "button",
      dataset: { reviewAction: action, reviewId },
      disabled: state.reviewsBusy,
    },
    iconName ? icon(iconName, { size: 16 }) : null,
    label,
  );
}

function reviewAdminCard(review) {
  const created = formatAdminReviewDate(review.created_at);
  const photoPaths = Array.isArray(review.photo_paths) ? review.photo_paths : [];
  const previews = Array.isArray(review.photo_previews) ? review.photo_previews : [];
  const photoCount = photoPaths.length;
  const photoLabel = photoCount === 1 ? "1 foto" : `${photoCount} fotos`;
  return el(
    "article",
    { class: "review-admin-card", dataset: { reviewId: review.id, status: review.status } },
    el(
      "div",
      { class: "review-admin-card__top" },
      el(
        "div",
        {},
        el("h3", { class: "review-admin-card__name", text: review.name }),
        el("p", {
          class: "review-admin-card__meta",
          text: `${"★".repeat(review.rating)}${"☆".repeat(5 - review.rating)} · ${review.rating} de 5${created ? ` · ${created}` : ""}${photoCount ? ` · ${photoLabel}` : ""}`,
        }),
      ),
      el("span", { class: `review-admin-card__status review-admin-card__status--${review.status}`, text: REVIEW_STATUSES[review.status] ?? review.status }),
    ),
    el("p", { class: "review-admin-card__comment", text: review.comment }),
    photoCount
      ? el(
          "div",
          { class: "review-admin-card__photos" },
          ...photoPaths.map((path, index) => {
            const preview = previews[index]?.path === path ? previews[index].url : "";
            const photoNumber = index + 1;
            return el(
              "div",
              { class: "review-admin-card__photo-item" },
              preview
                ? el(
                    "a",
                    {
                      class: "review-admin-card__photo",
                      href: preview,
                      target: "_blank",
                      rel: "noopener noreferrer",
                      title: "Abrir foto en una pestaña nueva",
                      "aria-label": `Abrir foto ${photoNumber} de la reseña de ${review.name}`,
                    },
                    el("img", { src: preview, alt: "", decoding: "sync", width: "240", height: "240" }),
                  )
                : el("span", { class: "review-admin-card__photo review-admin-card__photo--missing", text: "Sin vista previa" }),
              el(
                "button",
                {
                  class: "button button--outline button--sm review-admin-card__photo-remove",
                  type: "button",
                  dataset: { reviewAction: "remove-photo", reviewId: review.id, photoIndex: String(index) },
                  disabled: state.reviewsBusy,
                  "aria-label": `Quitar foto ${photoNumber} de la reseña de ${review.name}`,
                },
                icon("close", { size: 14 }),
                "Quitar",
              ),
            );
          }),
        )
      : null,
    el(
      "div",
      { class: "review-admin-card__actions" },
      review.status !== "approved" ? reviewActionButton("approve", review.id, "Aprobar", "check") : null,
      review.status !== "hidden" ? reviewActionButton("hide", review.id, "Ocultar") : null,
      reviewActionButton("edit", review.id, "Editar", "edit"),
      reviewActionButton("delete", review.id, "Eliminar", "trash"),
    ),
  );
}

function renderReviewAdmin() {
  const summary = $("#review-summary");
  const list = $("#review-list");
  if (!summary || !list) return;
  const message = $("#review-admin-message");
  if (message) {
    message.hidden = !state.reviewsError;
    message.textContent = state.reviewsError || "";
  }
  const pending = state.reviews.filter((review) => review.status === "pending").length;
  const approved = state.reviews.filter((review) => review.status === "approved").length;
  const hidden = state.reviews.filter((review) => review.status === "hidden").length;
  summary.textContent = state.reviewsBusy
    ? "Actualizando reseñas…"
    : state.reviewsError
      ? "No se pudieron cargar las reseñas."
      : `${pending} ${pending === 1 ? "pendiente" : "pendientes"} · ${approved} ${approved === 1 ? "aprobada" : "aprobadas"} · ${hidden} ${hidden === 1 ? "oculta" : "ocultas"}`;
  list.setAttribute("aria-busy", String(state.reviewsBusy));
  if (state.reviewsBusy && !state.reviews.length) {
    setChildren(list, el("p", { class: "repeater__empty", text: "Cargando reseñas…" }));
  } else if (!state.reviewsError && !state.reviews.length) {
    setChildren(list, el("p", { class: "repeater__empty", text: "Todavía no hay reseñas. Podés agregar una manual o esperar las que envíen desde la landing." }));
  } else if (!state.reviewsError) {
    setChildren(list, ...state.reviews.map(reviewAdminCard));
  } else {
    setChildren(list);
  }
  const add = $("#review-add-button");
  if (add) add.disabled = state.reviewsBusy;
  const submit = $("#review-submit");
  if (submit) submit.disabled = state.reviewsBusy;
  const cancel = $("#review-cancel");
  if (cancel) cancel.disabled = state.reviewsBusy;
}

function setReviewsBusy(busy) {
  state.reviewsBusy = Boolean(busy);
  renderReviewAdmin();
}

function hideReviewFormMessage() {
  const node = $("#review-form-message");
  if (!node) return;
  node.hidden = true;
  node.textContent = "";
}

function showReviewFormMessage(message) {
  const node = $("#review-form-message");
  if (!node) return;
  node.textContent = message;
  node.hidden = false;
}

function clearReviewEditorFields() {
  const name = $("#review-name");
  const rating = $("#review-rating");
  const comment = $("#review-comment");
  if (name) name.value = "";
  if (rating) rating.value = "5";
  if (comment) comment.value = "";
  for (const id of ["#review-name", "#review-rating", "#review-comment"]) {
    const control = $(id);
    if (control) control.removeAttribute("aria-invalid");
  }
}

function closeReviewEditor() {
  state.reviewDraft = null;
  const form = $("#review-form");
  if (form) {
    form.hidden = true;
    clearReviewEditorFields();
  }
  hideReviewFormMessage();
}

function openReviewEditor(review = null) {
  if (state.reviewsBusy) return;
  state.reviewDraft = review ? { mode: "edit", id: review.id } : { mode: "add" };
  const form = $("#review-form");
  if (!form) return;
  form.hidden = false;
  clearReviewEditorFields();
  $("#review-form-title").textContent = review ? "Editar reseña" : "Agregar reseña manual";
  $("#review-name").value = review?.name ?? "";
  $("#review-rating").value = String(review?.rating ?? 5);
  $("#review-comment").value = review?.comment ?? "";
  hideReviewFormMessage();
  for (const id of ["#review-name", "#review-rating", "#review-comment"]) {
    const control = $(id);
    if (control) control.removeAttribute("aria-invalid");
  }
  window.requestAnimationFrame(() => {
    form.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    focusWithoutScroll($("#review-name"));
  });
}

function upsertReviewInState(row) {
  const index = state.reviews.findIndex((review) => review.id === row.id);
  if (index >= 0) state.reviews[index] = row;
  else state.reviews.unshift(row);
  state.reviews = sortReviewsForAdmin(state.reviews);
}

async function handleReviewFormSubmit(event) {
  event.preventDefault();
  if (state.reviewsBusy || !state.reviewDraft) return;
  hideReviewFormMessage();
  const result = normalizeReviewInput({
    name: $("#review-name").value,
    rating: Number($("#review-rating").value),
    comment: $("#review-comment").value,
  });
  for (const id of ["#review-name", "#review-rating", "#review-comment"]) {
    const control = $(id);
    if (control) control.removeAttribute("aria-invalid");
  }
  if (!result.ok) {
    const first = result.errors[0];
    const target = first?.field === "rating" ? $("#review-rating") : first?.field === "comment" ? $("#review-comment") : $("#review-name");
    if (target) {
      target.setAttribute("aria-invalid", "true");
      focusWithoutScroll(target);
    }
    showReviewFormMessage(first?.message ?? "Revisá los datos de la reseña.");
    return;
  }
  const draft = state.reviewDraft;
  setReviewsBusy(true);
  try {
    const now = new Date().toISOString();
    let saved;
    if (state.demo) {
      await wait(160);
      if (draft.mode === "edit") {
        const existing = state.reviews.find((review) => review.id === draft.id);
        if (!existing) throw Object.assign(new Error("missing"), { code: "review_missing" });
        saved = { ...existing, ...result.review, updated_at: now };
      } else {
        saved = {
          id: newId("review"),
          ...result.review,
          status: "approved",
          created_at: now,
          updated_at: now,
          approved_at: now,
        };
      }
    } else if (draft.mode === "edit") {
      const { data, error } = await state.client.from("reviews").update(result.review).eq("id", draft.id).select(REVIEW_COLUMNS).single();
      if (error || !data) throw error ?? new Error("review_update");
      saved = normalizeReviewRow(data);
      if (!saved) throw new Error("review_update");
    } else {
      const { data, error } = await state.client
        .from("reviews")
        .insert({ ...result.review, status: "approved", approved_at: now }, { defaultToNull: false })
        .select(REVIEW_COLUMNS)
        .single();
      if (error || !data) throw error ?? new Error("review_insert");
      saved = normalizeReviewRow(data);
      if (!saved) throw new Error("review_insert");
    }
    if (!state.demo) saved = (await attachAdminReviewPhotoUrls([saved]))[0];
    upsertReviewInState(saved);
    closeReviewEditor();
    renderReviewAdmin();
    announce(draft.mode === "edit" ? "Reseña actualizada." : "Reseña manual agregada como aprobada.", { timeout: 3800 });
  } catch {
    showReviewFormMessage("No pudimos guardar la reseña. Intentá nuevamente.");
  } finally {
    setReviewsBusy(false);
  }
}

async function setReviewStatus(review, nextStatus) {
  if (state.reviewsBusy) return;
  setReviewsBusy(true);
  try {
    const now = new Date().toISOString();
    const patch = {
      status: nextStatus,
      approved_at: nextStatus === "approved" ? now : null,
    };
    let saved;
    if (state.demo) {
      await wait(150);
      saved = { ...review, ...patch, updated_at: now };
    } else {
      const { data, error } = await state.client.from("reviews").update(patch).eq("id", review.id).select(REVIEW_COLUMNS).single();
      if (error || !data) throw error ?? new Error("review_status");
      saved = normalizeReviewRow(data);
      if (!saved) throw new Error("review_status");
    }
    if (!state.demo) saved = (await attachAdminReviewPhotoUrls([saved]))[0];
    upsertReviewInState(saved);
    renderReviewAdmin();
    announce(nextStatus === "approved" ? "Reseña aprobada. Ya se muestra en la landing si el interruptor está activo." : "Reseña oculta. Ya no se muestra en la landing.", {
      timeout: 4200,
    });
  } catch {
    announce("No pudimos actualizar la reseña. Intentá nuevamente.", { tone: "error", timeout: 5200 });
  } finally {
    setReviewsBusy(false);
  }
}

async function deleteReviewById(id) {
  if (state.reviewsBusy) return;
  const review = state.reviews.find((item) => item.id === id);
  if (!review) return;
  setReviewsBusy(true);
  try {
    if (state.demo) {
      await wait(150);
    } else {
      const photoPaths = Array.isArray(review.photo_paths) ? review.photo_paths : [];
      if (photoPaths.length) {
        const { error: cleanupError } = await state.client.storage.from(REVIEW_PHOTOS_BUCKET).remove(photoPaths);
        if (cleanupError) throw Object.assign(new Error("review_photo_cleanup"), { code: "review_photo_cleanup" });
      }
      const { error } = await state.client.from("reviews").delete().eq("id", id);
      if (error) throw error;
    }
    state.reviews = state.reviews.filter((review) => review.id !== id);
    if (state.reviewDraft?.id === id) closeReviewEditor();
    renderReviewAdmin();
    announce("Reseña eliminada.", { timeout: 3500 });
  } catch (error) {
    announce(
      error?.code === "review_photo_cleanup"
        ? "No pudimos eliminar las fotos de Storage; la reseña no se eliminó."
        : "No pudimos eliminar la reseña. Intentá nuevamente.",
      { tone: "error", timeout: 5200 },
    );
  } finally {
    setReviewsBusy(false);
  }
}

async function removeReviewPhoto(review, photoIndex) {
  if (state.reviewsBusy) return;
  const photoPaths = Array.isArray(review.photo_paths) ? review.photo_paths : [];
  const path = photoPaths[photoIndex];
  if (!path) return;
  setReviewsBusy(true);
  try {
    if (state.demo) {
      await wait(150);
      const current = state.reviews.find((item) => item.id === review.id) ?? review;
      const nextPaths = (current.photo_paths ?? []).filter((_, index) => index !== photoIndex);
      const nextPreviews = (current.photo_previews ?? []).filter((_, index) => index !== photoIndex);
      upsertReviewInState({
        ...current,
        photo_paths: nextPaths,
        photo_previews: nextPreviews,
        updated_at: new Date().toISOString(),
      });
    } else {
      const { error: cleanupError } = await state.client.storage.from(REVIEW_PHOTOS_BUCKET).remove([path]);
      if (cleanupError) throw cleanupError;
      const nextPaths = photoPaths.filter((_, index) => index !== photoIndex);
      const { data, error } = await state.client
        .from("reviews")
        .update({ photo_paths: nextPaths })
        .eq("id", review.id)
        .select(REVIEW_COLUMNS)
        .single();
      if (error || !data) throw error ?? new Error("review_photo_remove");
      let saved = normalizeReviewRow(data);
      if (!saved) throw new Error("review_photo_remove");
      saved = (await attachAdminReviewPhotoUrls([saved]))[0];
      upsertReviewInState(saved);
    }
    renderReviewAdmin();
    announce("Foto quitada de la reseña.", { timeout: 3500 });
  } catch {
    announce("No pudimos quitar la foto. Intentá nuevamente.", { tone: "error", timeout: 5200 });
  } finally {
    setReviewsBusy(false);
  }
}

function handleReviewListClick(event) {
  const button = event.target instanceof Element ? event.target.closest("[data-review-action]") : null;
  if (!button || state.reviewsBusy) return;
  const review = state.reviews.find((item) => item.id === button.dataset.reviewId);
  if (!review) return;
  const action = button.dataset.reviewAction;
  if (action === "edit") openReviewEditor(review);
  else if (action === "approve") void setReviewStatus(review, "approved");
  else if (action === "hide") void setReviewStatus(review, "hidden");
  else if (action === "remove-photo") {
    const photoIndex = Number(button.dataset.photoIndex);
    if (!Number.isInteger(photoIndex) || !review.photo_paths?.[photoIndex]) return;
    openConfirmDialog({
      title: "Quitar foto",
      message: `¿Quitar la foto ${photoIndex + 1} de la reseña de “${review.name}”? También se eliminará de Storage.`,
      acceptLabel: "Quitar foto",
      onAccept: async () => {
        await removeReviewPhoto(review, photoIndex);
      },
    });
  }
  else if (action === "delete") {
    openConfirmDialog({
      title: "Eliminar reseña",
      message: `¿Eliminar la reseña de “${review.name}”?${review.photo_paths?.length ? " También se borrarán sus fotos." : ""} Esta acción no se puede deshacer.`,
      acceptLabel: "Eliminar reseña",
      onAccept: async () => {
        await deleteReviewById(review.id);
      },
    });
  }
}

function waitForUi() {
  return new Promise((resolve) => window.requestAnimationFrame(() => resolve(true)));
}

/* ---------- Gestión de fotos ---------- */

function setPhotoError(message) {
  const box = $("#photo-error");
  if (!message) {
    box.hidden = true;
    box.textContent = "";
  } else {
    box.textContent = message;
    box.hidden = false;
  }
}

function showPhotoError(message) {
  setPhotoError(message);
  announce(message, { tone: "error", timeout: 5500 });
}

function photoCategories() {
  return getGalleryCategories(state.content?.gallery?.customCategories ?? [], state.photos);
}

function clearPhotoCategoryError() {
  const node = $("#photo-category-error");
  if (!node) return;
  node.hidden = true;
  node.textContent = "";
}

function showPhotoCategoryError(message) {
  const node = $("#photo-category-error");
  if (!node) return;
  node.textContent = message;
  node.hidden = false;
}

function syncPhotoCategoryControls() {
  const select = $("#photo-category");
  const box = $("#photo-category-new");
  if (!select || !box) return;
  const isNew = select.value === "__new__";
  box.hidden = !isNew;
  if (!isNew) {
    const input = $("#photo-new-category");
    if (input) input.value = "";
    clearPhotoCategoryError();
  }
}

function refreshPhotoCategoryOptions(selectedId = "") {
  const select = $("#photo-category");
  if (!select) return;
  const desired = selectedId || select.value;
  const categories = photoCategories();
  setChildren(
    select,
    ...categories.map((category) => el("option", { value: category.id, text: category.label })),
    el("option", { value: "__new__", text: "+ Nueva categoría…" }),
  );
  select.value = categories.some((category) => category.id === desired) ? desired : CATEGORY_IDS[0];
  syncPhotoCategoryControls();
}

function handlePhotoCategoryChange() {
  setPhotoError("");
  const select = $("#photo-category");
  const isNew = select?.value === "__new__";
  syncPhotoCategoryControls();
  if (isNew) {
    const input = $("#photo-new-category");
    clearPhotoCategoryError();
    if (input) {
      input.value = "";
      window.requestAnimationFrame(() => input.focus());
    }
  }
}

async function handleAddPhotoCategory() {
  if (state.photoDialogBusy || !state.photoDraft) return;
  clearPhotoCategoryError();
  setPhotoError("");
  const input = $("#photo-new-category");
  if (!input) return;
  const raw = input.value;
  const label = normalizeCategoryLabel(raw);
  if (!label || label.length < 2) {
    showPhotoCategoryError("Escribí un nombre de al menos 2 caracteres, sin etiquetas HTML.");
    input.focus();
    return;
  }
  const slug = normalizeCategorySlug(label);
  if (!isValidCategorySlug(slug)) {
    showPhotoCategoryError("La categoría necesita al menos una letra o número. Probá con un nombre como “Frente / Calle”.");
    input.focus();
    return;
  }
  const categories = photoCategories();
  if (categories.some((category) => category.id === slug || normalizeCategorySlug(category.label) === slug)) {
    showPhotoCategoryError("Ya existe una categoría con ese nombre.");
    input.focus();
    return;
  }
  const custom = Array.isArray(state.content?.gallery?.customCategories) ? state.content.gallery.customCategories : [];
  if (custom.length >= MAX_CUSTOM_CATEGORIES) {
    showPhotoCategoryError(`Podés crear hasta ${MAX_CUSTOM_CATEGORIES} categorías personalizadas.`);
    return;
  }
  const snapshot = JSON.parse(JSON.stringify(state.content));
  const previous = { version: state.version, baseline: state.baseline, hasRemoteContent: state.hasRemoteContent };
  state.content.gallery.customCategories = [...custom, { id: slug, label }];
  if (validateContent(state.content).length) {
    state.content = snapshot;
    showPhotoCategoryError("Antes de crear una categoría, completá los campos pendientes del panel.");
    return;
  }
  setPhotoDialogBusy(true);
  try {
    const payload = prepareContentForSave(state.content);
    let savedContent = payload;
    let savedVersion = state.version + 1;
    if (state.demo) {
      await wait(160);
    } else {
      const { data, error } = await state.client.rpc("save_site_content", {
        p_content: payload,
        p_expected_version: state.version,
      });
      if (error) throw error;
      const saved = Array.isArray(data) ? data[0] : data;
      if (!saved || !Number.isInteger(Number(saved.version))) {
        throw Object.assign(new Error("Respuesta inesperada"), { code: "unexpected" });
      }
      savedContent = saved.content ?? payload;
      savedVersion = Number(saved.version);
    }
    state.content = contentForAdmin(savedContent);
    state.version = savedVersion;
    state.baseline = JSON.stringify(state.content);
    state.hasRemoteContent = true;
    refreshPhotoCategoryOptions(slug);
    const select = $("#photo-category");
    if (select) {
      select.value = slug;
      syncPhotoCategoryControls();
      select.focus();
    }
    hydrateModelFields();
    refreshDirtyUi();
    announce("Categoría agregada y guardada. Ya está disponible en el carrusel y sus filtros.", { timeout: 4300 });
  } catch (error) {
    state.content = snapshot;
    state.version = previous.version;
    state.baseline = previous.baseline;
    state.hasRemoteContent = previous.hasRemoteContent;
    const code = String(error?.code ?? "");
    const text = String(error?.message ?? "");
    showPhotoCategoryError(
      code === "version_conflict" || text.includes("version_conflict")
        ? "Otra sesión guardó cambios. Cerrá el panel y recargá antes de crear la categoría."
        : "No se pudo guardar la categoría. Revisá tu conexión e intentá de nuevo.",
    );
    refreshDirtyUi();
  } finally {
    setPhotoDialogBusy(false);
  }
}

function buildPhotoRow(photo, galleryIndex, galleryLength) {
  const url = resolvePhotoUrl(photo, state.config);
  const image = el("img", { class: "photo-row__thumb", src: url, alt: "", loading: "lazy", decoding: "async" });
  image.addEventListener("error", () => image.classList.add("is-broken"), { once: true });

  const top = el(
    "div",
    { class: "photo-row__top" },
    el(
      "div",
      { class: "photo-row__heading" },
      el("p", { class: "photo-row__meta", text: categoryLabel(photo.category, photoCategories()) }),
      el("h3", { class: "photo-row__title", text: photo.title }),
    ),
    el("span", { class: "photo-row__badge", text: `#${galleryIndex + 1}` }),
  );

  const actions = el(
    "div",
    { class: "photo-row__actions" },
    el(
      "button",
      { class: "button button--outline button--sm", type: "button", dataset: { photoAction: "edit", photoId: photo.id } },
      icon("edit", { size: 16 }),
      "Editar",
    ),
    actionButton("arrowUp", `Subir foto: ${photo.title}`, { photoAction: "move", dir: "-1", photoId: photo.id }, { disabled: galleryIndex === 0 }),
    actionButton("arrowDown", `Bajar foto: ${photo.title}`, { photoAction: "move", dir: "1", photoId: photo.id }, {
      disabled: galleryIndex === galleryLength - 1,
    }),
    actionButton("cover", "Usar como portada", { photoAction: "cover", photoId: photo.id }),
  );

  return el(
    "article",
    { class: "photo-row", dataset: { photoId: photo.id } },
    image,
    el(
      "div",
      { class: "photo-row__body" },
      top,
      el("p", { class: "photo-row__desc", text: photo.description }),
      actions,
    ),
  );
}

function renderCoverManager() {
  const root = $("#cover-manager");
  if (!root) return;
  const cover = state.photos[0] || null;
  if (!cover) {
    setChildren(
      root,
      el(
        "div",
        { class: "cover-empty" },
        el("span", { class: "icon-slot", "aria-hidden": "true" }, icon("image", { size: 28 })),
        el("strong", { text: "Todavía no hay portada." }),
        el("p", { text: "La portada es la primera imagen de la landing. Subila acá para empezar; después podés sumar fotos a la galería." }),
        el(
          "button",
          { class: "button button--accent button--sm", type: "button", dataset: { photoAction: "new-cover" } },
          icon("plus", { size: 16 }),
          "Agregar portada",
        ),
      ),
    );
    return;
  }
  const image = el("img", {
    class: "cover-card__thumb",
    src: resolvePhotoUrl(cover, state.config),
    alt: "",
    loading: "lazy",
    decoding: "async",
  });
  image.addEventListener("error", () => image.classList.add("is-broken"), { once: true });
  setChildren(
    root,
    el(
      "article",
      { class: "cover-card", dataset: { photoId: cover.id } },
      image,
      el(
        "div",
        { class: "cover-card__body" },
        el("p", { class: "cover-card__eyebrow" }, icon("cover", { size: 14 }), "Portada"),
        el("h3", { class: "cover-card__title", text: cover.title }),
        el("p", { class: "cover-card__meta", text: categoryLabel(cover.category, photoCategories()) }),
        el("p", { class: "cover-card__desc", text: cover.description }),
        el(
          "div",
          { class: "cover-card__actions" },
          el(
            "button",
            { class: "button button--outline button--sm", type: "button", dataset: { photoAction: "edit", photoId: cover.id } },
            icon("edit", { size: 16 }),
            "Editar foto",
          ),
          el(
            "button",
            { class: "button button--outline button--sm", type: "button", dataset: { photoAction: "new-cover" } },
            icon("plus", { size: 16 }),
            "Subir otra portada",
          ),
        ),
      ),
    ),
  );
}

function applyPhotoBusyState() {
  const list = $("#photo-list");
  if (list) list.inert = state.photoBusy;
  const coverManager = $("#cover-manager");
  if (coverManager) coverManager.inert = state.photoBusy;
  const add = $("#add-photo-button");
  if (add) add.disabled = state.photoBusy || !state.photos.length || state.photos.length >= MAX_PHOTOS;
  for (const button of $$('#cover-manager [data-photo-action="new-cover"]')) {
    button.disabled = state.photoBusy || state.photos.length >= MAX_PHOTOS;
    if (state.photoBusy) button.setAttribute("aria-busy", "true");
    else button.removeAttribute("aria-busy");
  }
  const panel = $("#panel-galeria");
  if (panel) panel.setAttribute("aria-busy", String(state.photoBusy));
}

function renderPhotoManager() {
  renderCoverManager();
  const list = $("#photo-list");
  const count = $("#photo-count");
  if (!list || !count) return;
  const gallery = state.photos.slice(1);
  count.textContent = `${gallery.length} ${gallery.length === 1 ? "foto" : "fotos"}`;
  if (!gallery.length) {
    setChildren(
      list,
      el(
        "div",
        { class: "photo-empty" },
        el("span", { class: "icon-slot", "aria-hidden": "true" }, icon("image", { size: 28 })),
        el("strong", { text: state.photos.length ? "Todavía no hay fotos en la galería." : "Primero agregá una portada." }),
        el("p", {
          text: state.photos.length
            ? "Sumá la primera foto con “Agregar foto a la galería”. La portada no se repite en el carrusel."
            : "Cuando tengas la portada, podrás agregar el resto de los ambientes con “Agregar foto a la galería”.",
        }),
      ),
    );
  } else {
    setChildren(list, ...gallery.map((photo, index) => buildPhotoRow(photo, index, gallery.length)));
  }
  applyPhotoBusyState();
}

function setPhotoBusy(busy) {
  state.photoBusy = busy;
  applyPhotoBusyState();
}

function setPhotoDialogBusy(busy) {
  state.photoDialogBusy = busy;
  const save = $("#photo-save");
  save.disabled = busy;
  save.setAttribute("aria-busy", String(busy));
  save.textContent = busy
    ? "Procesando…"
    : state.photoDraft?.mode === "edit"
      ? "Guardar cambios"
      : state.photoDraft?.asCover
        ? "Agregar portada"
        : "Agregar foto";
  $("#photo-cancel").disabled = busy;
  $("#photo-close").disabled = busy;
  $("#photo-pick-button").disabled = busy;
  $("#photo-file").disabled = busy;
  $("#photo-category").disabled = busy;
  const newCategory = $("#photo-new-category");
  if (newCategory) newCategory.disabled = busy;
  const addCategory = $("#photo-add-category");
  if (addCategory) addCategory.disabled = busy;
  $("#photo-title").disabled = busy;
  $("#photo-description").disabled = busy;
  refreshCropControls();
}

function releasePhotoSource(draft = state.photoDraft) {
  if (!draft) return;
  if (draft.source?.release) {
    try {
      draft.source.release();
    } catch {
      // El bitmap ya estaba liberado.
    }
  }
  draft.source = null;
  draft.cropReady = false;
}

function setCropEmptyMessage(message) {
  const node = $("#photo-preview-empty-text");
  if (node) node.textContent = message;
}

function refreshCropControls() {
  const draft = state.photoDraft;
  const ready = Boolean(draft?.cropReady && draft.source);
  const aspect = getCropAspect(draft?.crop);
  const zoom = ready ? clampCropState(draft.width, draft.height, draft.crop).zoom : PHOTO_CROP.defaultZoom;
  const minZoom = ready ? getMinCropZoom(draft.width, draft.height, draft.crop) : PHOTO_CROP.absoluteMinZoom;
  const controls = $("#photo-crop-controls");
  if (controls) controls.hidden = !ready;
  const aspectSelect = $("#photo-crop-aspect");
  if (aspectSelect) {
    aspectSelect.value = aspect.id;
    aspectSelect.disabled = !ready || state.photoDialogBusy;
  }
  for (const [selector, disabled] of [
    ["#photo-zoom-out", !ready || state.photoDialogBusy || zoom <= minZoom + 0.0001],
    ["#photo-zoom-in", !ready || state.photoDialogBusy || zoom >= PHOTO_CROP.maxZoom - 0.0001],
    ["#photo-zoom-slider", !ready || state.photoDialogBusy],
    ["#photo-crop-reset", !ready || state.photoDialogBusy],
  ]) {
    const control = $(selector);
    if (control) control.disabled = disabled;
  }
  const slider = $("#photo-zoom-slider");
  const percent = Math.round(zoom * 100);
  if (slider) {
    slider.min = String(Math.round(minZoom * 100));
    slider.max = String(Math.round(PHOTO_CROP.maxZoom * 100));
    slider.value = String(percent);
    slider.setAttribute("aria-valuetext", `${percent} %`);
  }
  const value = $("#photo-zoom-value");
  if (value) value.textContent = `${percent}%`;
}

function drawCropPreview() {
  const draft = state.photoDraft;
  const canvas = $("#photo-crop-canvas");
  if (!canvas || !draft?.cropReady || !draft.source) return;
  renderCropPreview(canvas, draft.source, draft.width, draft.height, draft.crop);
}

function refreshPhotoCropUi({ emptyMessage } = {}) {
  const draft = state.photoDraft;
  const ready = Boolean(draft?.cropReady && draft.source);
  const wrapper = $("#photo-preview");
  if (!wrapper) return;
  const aspect = getCropAspect(draft?.crop);
  const frame = ready ? getCropFrame(draft.width, draft.height, draft.crop) : null;
  wrapper.dataset.aspect = aspect.id;
  wrapper.dataset.ready = String(ready);
  const canvas = $("#photo-crop-canvas");
  const empty = $("#photo-preview-empty");
  const viewport = $("#photo-crop-viewport");
  const badge = $("#photo-crop-badge");
  const hint = $("#photo-crop-hint");
  if (viewport) {
    viewport.style.aspectRatio = frame ? `${frame.width} / ${frame.height}` : `${PHOTO_CROP.outputWidth} / ${PHOTO_CROP.outputHeight}`;
    viewport.setAttribute(
      "aria-label",
      `Visor de encuadre ${aspect.label}. Arrastrá la foto o usá las flechas para moverla.`,
    );
  }
  if (canvas) canvas.setAttribute("aria-label", `Vista previa del encuadre ${aspect.label}`);
  if (badge) badge.textContent = aspect.shortLabel;
  if (hint) {
    hint.textContent = frame
      ? `Arrastrá la foto para moverla. El zoom mínimo cubre todo el marco. Salida: ${frame.width} × ${frame.height} px.`
      : "Arrastrá la foto para moverla. El zoom mínimo cubre todo el marco sin fondos.";
  }
  if (ready) {
    if (canvas) canvas.hidden = false;
    if (empty) empty.hidden = true;
    drawCropPreview();
  } else {
    if (canvas) canvas.hidden = true;
    if (empty) empty.hidden = false;
    if (emptyMessage) setCropEmptyMessage(emptyMessage);
  }
  const fileName = $("#photo-file-name");
  if (fileName) {
    fileName.textContent =
      draft?.file?.name || (draft?.mode === "edit" ? "Conservar la foto actual" : "Ningún archivo seleccionado");
  }
  refreshCropControls();
}

function resetPhotoDraft() {
  photoFileSequence += 1;
  releasePhotoSource(state.photoDraft);
  state.photoDraft = null;
  state.cropDrag = null;
  setPhotoError("");
  const viewport = $("#photo-crop-viewport");
  if (viewport) viewport.classList.remove("is-dragging");
  const wrapper = $("#photo-preview");
  if (wrapper) wrapper.dataset.ready = "false";
  const aspect = getCropAspect(PHOTO_CROP.defaultAspect);
  if (wrapper) wrapper.dataset.aspect = aspect.id;
  const aspectSelect = $("#photo-crop-aspect");
  if (aspectSelect) aspectSelect.value = aspect.id;
  const badge = $("#photo-crop-badge");
  if (badge) badge.textContent = aspect.shortLabel;
  if (viewport) viewport.style.aspectRatio = `${PHOTO_CROP.outputWidth} / ${PHOTO_CROP.outputHeight}`;
  const canvas = $("#photo-crop-canvas");
  if (canvas) {
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    canvas.hidden = true;
  }
  const empty = $("#photo-preview-empty");
  if (empty) empty.hidden = false;
  setCropEmptyMessage("Elegí una foto para encuadrarla.");
  const controls = $("#photo-crop-controls");
  if (controls) controls.hidden = true;
}

function applyPhotoCropChange(nextCrop) {
  const draft = state.photoDraft;
  if (!draft?.cropReady || !draft.source || state.photoDialogBusy) return;
  draft.crop = clampCropState(draft.width, draft.height, { ...draft.crop, ...nextCrop });
  refreshPhotoCropUi();
}

function resetPhotoCropTransform() {
  const draft = state.photoDraft;
  applyPhotoCropChange(defaultCropState(getCropAspect(draft?.crop).id));
}

function changePhotoCropZoom(direction) {
  const draft = state.photoDraft;
  if (!draft?.cropReady) return;
  const next = Math.round((draft.crop.zoom + direction * PHOTO_CROP.zoomStep) * 100) / 100;
  applyPhotoCropChange({ zoom: next });
}

function handlePhotoCropAspectChange(event) {
  const draft = state.photoDraft;
  if (!draft?.cropReady || !draft.source || state.photoDialogBusy) return;
  const aspect = getCropAspect(event.currentTarget.value).id;
  draft.crop = defaultCropState(aspect);
  refreshPhotoCropUi();
}

function handlePhotoCropPointerDown(event) {
  const draft = state.photoDraft;
  const viewport = $("#photo-crop-viewport");
  if (!viewport || !draft?.cropReady || state.photoDialogBusy) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  if (!event.isPrimary) return;
  event.preventDefault();
  state.cropDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    originX: draft.crop.offsetX,
    originY: draft.crop.offsetY,
  };
  try {
    viewport.setPointerCapture(event.pointerId);
  } catch {
    // La captura es opcional; los eventos siguen llegando al visor.
  }
  viewport.classList.add("is-dragging");
  focusWithoutScroll(viewport);
}

function handlePhotoCropPointerMove(event) {
  const drag = state.cropDrag;
  const draft = state.photoDraft;
  const viewport = $("#photo-crop-viewport");
  if (!drag || !draft?.cropReady || !viewport || drag.pointerId !== event.pointerId) return;
  event.preventDefault();
  const rect = viewport.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const frame = getCropFrame(draft.width, draft.height, draft.crop);
  const factorX = frame.width / rect.width;
  const factorY = frame.height / rect.height;
  const next = clampCropState(draft.width, draft.height, {
    zoom: draft.crop.zoom,
    aspect: draft.crop.aspect,
    offsetX: drag.originX + (event.clientX - drag.startX) * factorX,
    offsetY: drag.originY + (event.clientY - drag.startY) * factorY,
  });
  if (next.offsetX === draft.crop.offsetX && next.offsetY === draft.crop.offsetY) return;
  draft.crop = next;
  drawCropPreview();
  refreshCropControls();
}

function finishPhotoCropDrag(event) {
  const drag = state.cropDrag;
  const viewport = $("#photo-crop-viewport");
  if (!drag || (event && event.pointerId !== drag.pointerId)) return;
  state.cropDrag = null;
  if (viewport) {
    viewport.classList.remove("is-dragging");
    if (event?.type !== "lostpointercapture") {
      try {
        viewport.releasePointerCapture(event.pointerId);
      } catch {
        // Sin captura activa.
      }
    }
  }
}

function handlePhotoCropKeyDown(event) {
  const draft = state.photoDraft;
  if (!draft?.cropReady || state.photoDialogBusy) return;
  const step = 30;
  let offsetX = draft.crop.offsetX;
  let offsetY = draft.crop.offsetY;
  if (event.key === "ArrowLeft") offsetX -= step;
  else if (event.key === "ArrowRight") offsetX += step;
  else if (event.key === "ArrowUp") offsetY -= step;
  else if (event.key === "ArrowDown") offsetY += step;
  else return;
  event.preventDefault();
  applyPhotoCropChange({ offsetX, offsetY });
}

function openPhotoDialog(mode, photoId = null, { asCover = false } = {}) {
  if (state.photoBusy) return;
  const existing = photoId ? state.photos.find((photo) => photo.id === photoId) ?? null : null;
  if (mode === "edit" && !existing) return;
  if (mode === "add" && state.photos.length >= MAX_PHOTOS) {
    announce(`Llegaste al máximo de ${MAX_PHOTOS} fotos. Eliminá alguna para agregar otra.`, { tone: "error" });
    return;
  }
  const coverMode = mode === "add" && asCover === true;
  const initialCropAspect = coverMode ? "4:3" : PHOTO_CROP.defaultAspect;
  if (mode === "add" && !coverMode && !state.photos.length) {
    announce("Primero agregá una portada. Después podés sumar fotos a la galería.", { tone: "error" });
    return;
  }
  resetPhotoDraft();
  state.photoDraft = {
    mode,
    asCover: coverMode,
    id: existing?.id ?? null,
    existing,
    file: null,
    source: null,
    width: 0,
    height: 0,
    cropReady: false,
    cropError: false,
    crop: defaultCropState(initialCropAspect),
  };
  photoFileSequence += 1;
  $("#photo-form").reset();
  refreshPhotoCategoryOptions(existing?.category ?? CATEGORY_IDS[0]);
  $("#photo-category").value = existing?.category ?? CATEGORY_IDS[0];
  syncPhotoCategoryControls();
  $("#photo-title").value = existing?.title ?? "";
  $("#photo-description").value = existing?.description ?? "";
  $("#photo-dialog-title").textContent = mode === "edit" ? "Editar foto" : coverMode ? "Agregar portada" : "Agregar foto";
  $("#photo-save").textContent = mode === "edit" ? "Guardar cambios" : coverMode ? "Agregar portada" : "Agregar foto";
  const deleteButton = $("#photo-delete");
  if (deleteButton) deleteButton.hidden = mode !== "edit";
  setPhotoError("");
  refreshPhotoCropUi({ emptyMessage: mode === "edit" ? "Cargando la foto actual…" : "Elegí una foto para encuadrarla." });
  const dialog = $("#photo-dialog");
  if (!dialog.open) dialog.showModal();
  lockScroll(true);
  if (mode === "edit" && existing) void loadExistingPhotoIntoDraft(state.photoDraft);
  window.requestAnimationFrame(() => {
    focusWithoutScroll(mode === "edit" ? $("#photo-title") : $("#photo-pick-button"));
  });
}

function requestClosePhotoDialog() {
  if (state.photoDialogBusy) return;
  const dialog = $("#photo-dialog");
  if (dialog.open) dialog.close();
}

async function handlePhotoFileChange() {
  setPhotoError("");
  const input = $("#photo-file");
  const file = input.files?.[0] ?? null;
  if (!file) return;
  const draft = state.photoDraft;
  if (!draft) return;
  const token = ++photoFileSequence;
  const loaded = await createCropSource(file);
  if (token !== photoFileSequence) {
    loaded.release?.();
    return;
  }
  if (!loaded.ok) {
    loaded.release?.();
    input.value = "";
    showPhotoError(describeImageError(loaded.code));
    $("#photo-pick-button").focus();
    return;
  }
  if (state.photoDraft !== draft) {
    loaded.release?.();
    return;
  }
  releasePhotoSource(draft);
  draft.file = file;
  draft.source = loaded.source;
  draft.width = loaded.width;
  draft.height = loaded.height;
  draft.cropReady = true;
  draft.cropError = false;
  draft.crop = defaultCropState(draft.asCover ? "4:3" : detectCropAspect(loaded.width, loaded.height));
  refreshPhotoCropUi();
  setPhotoError("");
}

async function loadExistingPhotoIntoDraft(draft) {
  const url = resolvePhotoUrl(draft.existing, state.config);
  if (!url) {
    if (state.photoDraft !== draft) return;
    draft.cropError = true;
    refreshPhotoCropUi({ emptyMessage: "No pudimos cargar la foto actual. Probá elegir una nueva." });
    showPhotoError("No pudimos cargar la foto actual para encuadrarla. Probá eligiendo una imagen nueva.");
    return;
  }
  try {
    const response = await fetch(url, { cache: "no-store", credentials: "omit" });
    if (!response.ok) throw new Error("fetch");
    const loaded = await createCropSource(await response.blob());
    if (state.photoDraft !== draft || draft.source) {
      loaded.release?.();
      return;
    }
    if (!loaded.ok) {
      draft.cropError = true;
      refreshPhotoCropUi({ emptyMessage: "No pudimos preparar la foto actual. Probá elegir una nueva." });
      showPhotoError("No pudimos preparar la foto actual para encuadrarla. Probá eligiendo una imagen nueva.");
      return;
    }
    draft.source = loaded.source;
    draft.width = loaded.width;
    draft.height = loaded.height;
    draft.cropReady = true;
    draft.cropError = false;
    draft.crop = defaultCropState(detectCropAspect(loaded.width, loaded.height));
    refreshPhotoCropUi();
  } catch {
    if (state.photoDraft !== draft) return;
    draft.cropError = true;
    refreshPhotoCropUi({ emptyMessage: "No pudimos cargar la foto actual. Probá elegir una nueva." });
    showPhotoError("No pudimos cargar la foto actual para encuadrarla. Probá eligiendo una imagen nueva.");
  }
}

function newStoragePath(extension) {
  if (!globalThis.crypto || typeof globalThis.crypto.randomUUID !== "function") {
    throw Object.assign(new Error("No se pudo generar el nombre del archivo."), { code: "uuid" });
  }
  return `${globalThis.crypto.randomUUID()}.${extension}`;
}

function nextPhotoOrder() {
  return state.photos.reduce((max, photo) => Math.max(max, Number(photo.sort_order) || 0), -1) + 1;
}

async function uploadPreparedPhoto(prepared) {
  if (state.demo) {
    await wait(160);
    const objectUrl = URL.createObjectURL(prepared.blob);
    demoBlobUrls.add(objectUrl);
    return objectUrl;
  }
  const path = newStoragePath(prepared.ext);
  const { error } = await state.client.storage.from(PHOTO_BUCKET).upload(path, prepared.blob, {
    contentType: prepared.mime,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw Object.assign(new Error("upload"), { code: "upload" });
  return path;
}

async function removeStoredPhotos(paths) {
  if (!Array.isArray(paths) || paths.length === 0) return true;
  try {
    const { error } = await state.client.storage.from(PHOTO_BUCKET).remove(paths);
    return !error;
  } catch {
    return false;
  }
}

function photoErrorMessage(error) {
  const code = error?.code;
  if (code === "upload") return "No se pudo subir la imagen a Storage. Verificá que el bucket y sus políticas estén creados.";
  if (code === "upload_record") {
    return error?.cleanupFailed
      ? "No se pudo guardar la ficha de la foto. El archivo subido quedó en Storage; podés limpiarlo desde Supabase."
      : "La imagen se subió, pero no se pudo guardar su ficha. Intentá de nuevo.";
  }
  if (code === "update_record") {
    return error?.cleanupFailed
      ? "No se pudo actualizar la ficha de la foto. El archivo nuevo quedó en Storage; podés limpiarlo desde Supabase."
      : "No se pudo actualizar la ficha de la foto. Tus cambios no se guardaron.";
  }
  if (code === "delete_record") return "No se pudo eliminar la foto. Intentá nuevamente.";
  if (code === "reorder") return "No se pudo guardar el nuevo orden. La lista quedó como estaba.";
  if (code === "data") return "No pudimos cargar las fotos desde Supabase. Revisá tu conexión.";
  return "No pudimos completar la operación con la foto. Intentá nuevamente.";
}

async function handlePhotoSubmit(event) {
  event.preventDefault();
  if (state.photoDialogBusy || !state.photoDraft) return;
  setPhotoError("");
  const draft = state.photoDraft;
  const category = $("#photo-category").value;
  const title = cleanLine($("#photo-title").value, LIMITS.photoTitle);
  const description = cleanText($("#photo-description").value, LIMITS.photoDescription);

  if (draft.mode === "add" && !draft.file) {
    showPhotoError("Elegí una imagen JPEG, PNG, WebP o AVIF para encuadrarla.");
    $("#photo-pick-button").focus();
    return;
  }
  if (!draft.cropReady || !draft.source) {
    const message =
      draft.mode === "edit"
        ? draft.cropError
          ? "No pudimos cargar la foto actual para editarla. Elegí una imagen nueva para continuar."
          : "Esperá a que termine de cargar la foto actual para encuadrarla."
        : "Elegí una foto para encuadrarla.";
    showPhotoError(message);
    if (draft.mode === "add" || draft.cropError) $("#photo-pick-button").focus();
    return;
  }
  if (!photoCategories().some((item) => item.id === category)) {
    showPhotoError(category === "__new__" ? "Agregá la nueva categoría o elegí una existente para la foto." : "Elegí una categoría válida para la foto.");
    $("#photo-category").focus();
    return;
  }
  if (!title) {
    showPhotoError("Escribe un título para identificar la foto en la galería.");
    $("#photo-title").focus();
    return;
  }
  if (title.length > LIMITS.photoTitle) {
    showPhotoError(`El título admite hasta ${LIMITS.photoTitle} caracteres.`);
    $("#photo-title").focus();
    return;
  }
  if (!description) {
    showPhotoError("Escribe una descripción: se muestra debajo del título.");
    $("#photo-description").focus();
    return;
  }
  if (description.length > LIMITS.photoDescription) {
    showPhotoError(`La descripción admite hasta ${LIMITS.photoDescription} caracteres.`);
    $("#photo-description").focus();
    return;
  }

  setPhotoDialogBusy(true);
  let cleanupFailed = false;
  try {
    const prepared = await exportCroppedImage(draft.source, draft.width, draft.height, draft.crop);
    if (!prepared.ok) {
      showPhotoError(describeImageError(prepared.code));
      return;
    }
    const expectedFrame = getCropFrame(draft.width, draft.height, draft.crop);
    if (prepared.width !== expectedFrame.width || prepared.height !== expectedFrame.height) {
      throw Object.assign(new Error("crop_dimensions"), { code: "crop" });
    }

    if (draft.mode === "add") {
      let addedPhoto = null;
      if (state.demo) {
        await wait(220);
        const objectUrl = URL.createObjectURL(prepared.blob);
        demoBlobUrls.add(objectUrl);
        addedPhoto = {
          id: newId("photo"),
          storage_path: "",
          demoUrl: objectUrl,
          category,
          title,
          description,
          sort_order: nextPhotoOrder(),
          created_at: new Date().toISOString(),
        };
        state.photos.push(addedPhoto);
      } else {
        const path = await uploadPreparedPhoto(prepared);
        const { data: inserted, error } = await state.client
          .from("photos")
          .insert({ storage_path: path, category, title, description, sort_order: nextPhotoOrder() })
          .select("id,storage_path,category,title,description,sort_order,created_at")
          .single();
        if (error || !inserted) {
          const cleaned = await removeStoredPhotos([path]);
          throw Object.assign(new Error("insert"), { code: "upload_record", cleanupFailed: !cleaned });
        }
        const photo = normalizePhotoRow(inserted);
        if (!photo) {
          const cleaned = await removeStoredPhotos([path]);
          throw Object.assign(new Error("insert"), { code: "upload_record", cleanupFailed: !cleaned });
        }
        addedPhoto = photo;
        state.photos.push(photo);
      }
      state.photos = sortPhotos(state.photos);
      if (draft.asCover && addedPhoto) {
        const orderedIds = [addedPhoto.id, ...state.photos.filter((photo) => photo.id !== addedPhoto.id).map((photo) => photo.id)];
        if (!state.demo) {
          const { error: reorderError } = await state.client.rpc("reorder_photos", { p_ids: orderedIds });
          if (reorderError) {
            renderPhotoManager();
            $("#photo-dialog").close();
            announce("La portada se agregó, pero quedó al final porque no se pudo reordenar. Tocá “Usar como portada” para asignarla.", {
              tone: "error",
              timeout: 6500,
            });
            return;
          }
        } else {
          await wait(120);
        }
        const byId = new Map(state.photos.map((photo) => [photo.id, photo]));
        state.photos = orderedIds
          .map((id, order) => {
            const photo = byId.get(id);
            return photo ? { ...photo, sort_order: order } : null;
          })
          .filter(Boolean);
      }
      renderPhotoManager();
      $("#photo-dialog").close();
      announce(
        draft.asCover
          ? state.demo
            ? "Portada agregada a la demostración local."
            : "Portada agregada. La landing la mostrará al recargar."
          : state.demo
            ? "Foto agregada a la demostración local."
            : "Foto agregada a la galería.",
        { timeout: 4000 },
      );
      return;
    }

    const existing = draft.existing;
    if (!existing) return;

    if (state.demo) {
      await wait(220);
      existing.category = category;
      existing.title = title;
      existing.description = description;
      const previousUrl = existing.demoUrl;
      const objectUrl = URL.createObjectURL(prepared.blob);
      demoBlobUrls.add(objectUrl);
      existing.demoUrl = objectUrl;
      existing.storage_path = "";
      if (previousUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(previousUrl);
        demoBlobUrls.delete(previousUrl);
      }
    } else {
      const path = await uploadPreparedPhoto(prepared);
      const previousPath = existing.storage_path;
      const { data: updated, error } = await state.client
        .from("photos")
        .update({ storage_path: path, category, title, description })
        .eq("id", existing.id)
        .select("id,storage_path,category,title,description,sort_order,created_at")
        .single();
      if (error || !updated) {
        const cleaned = await removeStoredPhotos([path]);
        throw Object.assign(new Error("update"), { code: "update_record", cleanupFailed: !cleaned });
      }
      const photo = normalizePhotoRow(updated);
      if (!photo) throw Object.assign(new Error("update"), { code: "update_record" });
      Object.assign(existing, photo);
      if (previousPath && previousPath !== path) {
        cleanupFailed = !(await removeStoredPhotos([previousPath]));
      }
    }

    renderPhotoManager();
    $("#photo-dialog").close();
    if (cleanupFailed) {
      announce("Foto actualizada, pero el archivo anterior no se pudo borrar de Storage. Podés limpiarlo desde Supabase.", {
        tone: "error",
        timeout: 6500,
      });
    } else {
      announce(state.demo ? "Cambios de la foto aplicados en la demostración." : "Foto actualizada. La landing ya muestra los cambios al recargar.", { timeout: 4200 });
    }
  } catch (error) {
    showPhotoError(
      error?.code === "crop"
        ? "No pudimos generar el recorte elegido. Probá con otra imagen."
        : photoErrorMessage(error),
    );
  } finally {
    setPhotoDialogBusy(false);
  }
}

async function movePhoto(photoId, targetIndex, { cover = false } = {}) {
  if (state.photoBusy) return;
  const from = state.photos.findIndex((photo) => photo.id === photoId);
  if (from < 0) return;
  const to = cover ? 0 : Math.max(0, Math.min(state.photos.length - 1, targetIndex));
  if (from === to) return;
  const next = state.photos.map((photo) => ({ ...photo }));
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  next.forEach((photo, index) => {
    photo.sort_order = index;
  });

  setPhotoBusy(true);
  try {
    if (!state.demo) {
      const { error } = await state.client.rpc("reorder_photos", { p_ids: next.map((photo) => photo.id) });
      if (error) throw Object.assign(new Error(String(error.message ?? "reorder")), { code: "reorder" });
    } else {
      await wait(150);
    }
    state.photos = next;
    renderPhotoManager();
    announce(cover ? "Portada actualizada. La landing la mostrará al recargar." : "Orden de las fotos actualizado.", { timeout: 3800 });
  } catch (error) {
    if (String(error?.message ?? "").includes("invalid_order")) {
      try {
        const { data, error: loadError } = await state.client
          .from("photos")
          .select("id,storage_path,category,title,description,sort_order,created_at")
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true });
        if (loadError) throw loadError;
        state.photos = sortPhotos((data ?? []).map((row) => normalizePhotoRow(row)).filter(Boolean));
        renderPhotoManager();
        announce("La galería cambió en otra pestaña. Recargamos las fotos; revisá el orden y volvé a intentar.", { tone: "error", timeout: 6500 });
      } catch {
        announce(photoErrorMessage(error), { tone: "error", timeout: 5000 });
      }
    } else {
      announce(photoErrorMessage(error), { tone: "error", timeout: 5000 });
    }
  } finally {
    setPhotoBusy(false);
  }
}

async function deletePhoto(photoId) {
  if (state.photoBusy) return;
  const photo = state.photos.find((item) => item.id === photoId);
  if (!photo) return;
  setPhotoBusy(true);
  let cleanupFailed = false;
  try {
    if (state.demo) {
      await wait(180);
      if (photo.demoUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(photo.demoUrl);
        demoBlobUrls.delete(photo.demoUrl);
      }
    } else {
      const { error } = await state.client.from("photos").delete().eq("id", photo.id);
      if (error) throw Object.assign(new Error("delete"), { code: "delete_record" });
      if (photo.storage_path) {
        const { error: cleanupError } = await state.client.storage.from(PHOTO_BUCKET).remove([photo.storage_path]);
        cleanupFailed = Boolean(cleanupError);
      }
    }
    state.photos = state.photos.filter((item) => item.id !== photoId);
    renderPhotoManager();
    const dialog = $("#photo-dialog");
    if (dialog.open) dialog.close();
    announce(
      cleanupFailed
        ? "Foto eliminada de la galería. El archivo anterior quedó en Storage; podés limpiarlo desde Supabase."
        : "Foto eliminada de la galería.",
      { tone: cleanupFailed ? "error" : "info", timeout: cleanupFailed ? 6000 : 3500 },
    );
  } catch (error) {
    showPhotoError(photoErrorMessage(error));
  } finally {
    setPhotoBusy(false);
  }
}

function openConfirmDialog({ title, message, acceptLabel = "Eliminar", onAccept }) {
  state.confirmAction = onAccept;
  $("#confirm-title").textContent = title;
  $("#confirm-message").textContent = message;
  $("#confirm-accept").textContent = acceptLabel;
  const dialog = $("#confirm-dialog");
  if (!dialog.open) dialog.showModal();
}

function closeConfirmDialog() {
  const dialog = $("#confirm-dialog");
  if (dialog.open) dialog.close();
}

function bindPhotoDialog() {
  const dialog = $("#photo-dialog");
  $("#photo-close").addEventListener("click", requestClosePhotoDialog);
  $("#photo-cancel").addEventListener("click", requestClosePhotoDialog);
  $("#photo-pick-button").addEventListener("click", () => {
    if (!state.photoDialogBusy) $("#photo-file").click();
  });
  const viewport = $("#photo-crop-viewport");
  viewport.addEventListener("pointerdown", handlePhotoCropPointerDown);
  viewport.addEventListener("pointermove", handlePhotoCropPointerMove);
  viewport.addEventListener("pointerup", finishPhotoCropDrag);
  viewport.addEventListener("pointercancel", finishPhotoCropDrag);
  viewport.addEventListener("lostpointercapture", finishPhotoCropDrag);
  viewport.addEventListener("keydown", handlePhotoCropKeyDown);
  $("#photo-zoom-out").addEventListener("click", () => changePhotoCropZoom(-1));
  $("#photo-zoom-in").addEventListener("click", () => changePhotoCropZoom(1));
  $("#photo-zoom-slider").addEventListener("input", (event) => {
    applyPhotoCropChange({ zoom: Number(event.currentTarget.value) / 100 });
  });
  $("#photo-crop-aspect").addEventListener("change", handlePhotoCropAspectChange);
  $("#photo-crop-reset").addEventListener("click", resetPhotoCropTransform);
  $("#photo-category").addEventListener("change", handlePhotoCategoryChange);
  $("#photo-add-category").addEventListener("click", () => {
    void handleAddPhotoCategory();
  });
  $("#photo-new-category").addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void handleAddPhotoCategory();
  });
  $("#photo-form").addEventListener("submit", handlePhotoSubmit);
  $("#photo-file").addEventListener("change", handlePhotoFileChange);
  $("#photo-delete").addEventListener("click", () => {
    const draft = state.photoDraft;
    if (!draft || draft.mode !== "edit" || !draft.existing || state.photoDialogBusy) return;
    const photo = draft.existing;
    openConfirmDialog({
      title: "Eliminar foto",
      message: `¿Eliminar “${photo.title}”? Se quitará de la galería pública y del almacenamiento. Esta acción no se puede deshacer.`,
      acceptLabel: "Eliminar foto",
      onAccept: async () => {
        await deletePhoto(photo.id);
      },
    });
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) requestClosePhotoDialog();
  });
  dialog.addEventListener("cancel", (event) => {
    if (state.photoDialogBusy) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    resetPhotoDraft();
    lockScroll(false);
  });
}

function bindConfirmDialog() {
  const dialog = $("#confirm-dialog");
  $("#confirm-cancel").addEventListener("click", closeConfirmDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeConfirmDialog();
  });
  dialog.addEventListener("close", () => {
    state.confirmAction = null;
  });
  $("#confirm-accept").addEventListener("click", async () => {
    const action = state.confirmAction;
    if (!action) return;
    const accept = $("#confirm-accept");
    const cancel = $("#confirm-cancel");
    accept.disabled = true;
    cancel.disabled = true;
    try {
      await action();
    } finally {
      accept.disabled = false;
      cancel.disabled = false;
      closeConfirmDialog();
    }
  });
}

/* ---------- Eventos ---------- */

function bindEvents() {
  const availabilityRoot = $("#availability-editor");
  if (availabilityRoot) {
    availabilityRoot.addEventListener("click", handleAvailabilityEditorClick);
    availabilityRoot.addEventListener("keydown", handleAvailabilityEditorKeydown);
    availabilityRoot.addEventListener("input", handleAvailabilityEditorInput);
    availabilityRoot.addEventListener("pointerdown", handleAvailabilityEditorPointerDown);
  }
  window.addEventListener("pointermove", handleAvailabilityEditorPointerMove, { passive: true });
  window.addEventListener("pointerup", handleAvailabilityEditorPointerUp, { passive: true });
  window.addEventListener("pointercancel", handleAvailabilityEditorPointerCancel, { passive: true });
  for (const tab of $$(".admin-tab")) {
    tab.addEventListener("click", () => activateTab(tab.dataset.tab));
  }
  $("#admin-tabs").addEventListener("keydown", (event) => {
    const current = document.activeElement instanceof HTMLElement ? document.activeElement.closest(".admin-tab") : null;
    if (!current) return;
    let index = TABS.indexOf(current.dataset.tab);
    if (event.key === "ArrowRight") index = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") index = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") index = 0;
    else if (event.key === "End") index = TABS.length - 1;
    else return;
    event.preventDefault();
    activateTab(TABS[index], { focus: true });
  });

  const form = $("#content-form");
  form.addEventListener("input", handleModelInput);
  form.addEventListener("submit", handleSaveContent);
  form.addEventListener("click", async (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const listButton = target.closest("[data-list-action]");
    if (listButton) {
      await handleListAction(listButton);
      return;
    }
    if (target.closest("#apply-location-reference")) {
      if (state.contentBusy || !state.content?.location) return;
      state.content.location.mapInput = REFERENCE_MAP_URL;
      hydrateModelFields();
      refreshDirtyUi();
      announce("Enlace de referencia aplicado al campo de ubicación. Guardá los cambios para publicarlo en la landing.", {
        timeout: 4800,
      });
      const mapField = $('[data-model="location.mapInput"]');
      if (mapField) focusWithoutScroll(mapField);
      return;
    }
    const addPhoto = target.closest("#add-photo-button");
    if (addPhoto) {
      openPhotoDialog("add");
      return;
    }
    const photoButton = target.closest("[data-photo-action]");
    if (!photoButton || state.photoBusy) return;
    if (photoButton.dataset.photoAction === "new-cover") {
      openPhotoDialog("add", null, { asCover: true });
      return;
    }
    const photoId = photoButton.dataset.photoId;
    const index = state.photos.findIndex((photo) => photo.id === photoId);
    if (index < 0) return;
    if (photoButton.dataset.photoAction === "edit") openPhotoDialog("edit", photoId);
    else if (photoButton.dataset.photoAction === "move") await movePhoto(photoId, index + Number(photoButton.dataset.dir));
    else if (photoButton.dataset.photoAction === "cover") await movePhoto(photoId, 0, { cover: true });
  });

  $("#review-add-button").addEventListener("click", () => openReviewEditor());
  $("#review-cancel").addEventListener("click", closeReviewEditor);
  $("#review-submit").addEventListener("click", handleReviewFormSubmit);
  $("#review-form").addEventListener("keydown", (event) => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      void handleReviewFormSubmit(event);
    }
  });
  $("#review-list").addEventListener("click", handleReviewListClick);

  $("#discard-button").addEventListener("click", handleDiscard);
  $("#logout-button").addEventListener("click", handleLogout);
  $("#login-form").addEventListener("submit", handleLogin);
  $("#toggle-password").addEventListener("click", () => {
    const input = $("#login-password");
    const button = $("#toggle-password");
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    button.textContent = showing ? "Mostrar" : "Ocultar";
    button.setAttribute("aria-label", showing ? "Mostrar contraseña" : "Ocultar contraseña");
    button.setAttribute("aria-pressed", String(!showing));
  });
  $("#login-email").addEventListener("input", () => showLoginError(""));
  $("#login-password").addEventListener("input", () => showLoginError(""));

  bindPhotoDialog();
  bindConfirmDialog();

  window.addEventListener("beforeunload", (event) => {
    if (!state.workspaceActive || !isDirty()) return;
    event.preventDefault();
    event.returnValue = "";
  });
}

/* ---------- Arranque ---------- */

async function init() {
  initIcons();
  buildPanels();
  bindEvents();
  state.config = readConfig();
  if (state.config.invalid) {
    applyBrandLabels();
    showView("fatal");
    return;
  }
  applyBrandLabels();
  if (state.config.demo) {
    $("#demo-link").hidden = false;
    const wantsDemo = new URLSearchParams(window.location.search).get("demo") === "1";
    if (wantsDemo) await startDemoWorkspace();
    else showView("setup");
    return;
  }

  const library = globalThis.supabase;
  if (!library || typeof library.createClient !== "function") {
    showView("fatal");
    return;
  }
  state.client = library.createClient(state.config.supabaseUrl, state.config.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  state.client.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT" && state.workspaceActive) handleSignedOut();
    else if (event === "SIGNED_IN" && session && !state.workspaceActive) enterWorkspace(session);
  });

  try {
    const { data, error } = await state.client.auth.getSession();
    if (error) {
      showView("login");
      showLoginError("No pudimos comprobar tu sesión. Volvé a intentar.");
      return;
    }
    if (data.session) await enterWorkspace(data.session);
    else showView("login");
  } catch {
    showView("login");
    showLoginError("No pudimos conectar con Supabase. Revisá tu conexión.");
  }
}

init();
