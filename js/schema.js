/**
 * Contrato de datos compartido por la landing y el panel.
 * Todo lo que llega de Supabase se vuelve a normalizar antes de mostrarse.
 */

export const PHOTO_BUCKET = "property-photos";
export const REVIEW_PHOTOS_BUCKET = "review-photos";

export const CATEGORIES = Object.freeze([
  { id: "living-comedor", label: "Living & Comedor" },
  { id: "cocina", label: "Cocina" },
  { id: "dormitorios", label: "Dormitorios" },
  { id: "banos", label: "Baños" },
  { id: "exterior-patio", label: "Exterior / Patio" },
  { id: "equipamiento", label: "Equipamiento" },
]);

export const CATEGORY_IDS = Object.freeze(CATEGORIES.map((category) => category.id));
export const MAX_CUSTOM_CATEGORIES = 12;
export const CATEGORY_SLUG_MAX = 48;
export const CATEGORY_LABEL_MAX = 40;
export const CATEGORY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const AC_MODES = Object.freeze([
  { id: "frio-calor", label: "Frío y calor" },
  { id: "frio", label: "Solo frío" },
  { id: "calor", label: "Solo calor" },
]);
export const AC_MODE_IDS = Object.freeze(AC_MODES.map((mode) => mode.id));
export const FACT_ICON_OPTIONS = Object.freeze([
  { id: "bed", label: "Cama" },
  { id: "bath", label: "Baño" },
  { id: "home", label: "Casa" },
  { id: "car", label: "Cochera" },
  { id: "ruler", label: "Metros cuadrados" },
  { id: "pool", label: "Piscina" },
  { id: "snow", label: "Frío / aire acondicionado" },
  { id: "sun", label: "Sol / exterior" },
  { id: "check", label: "Incluido" },
  { id: "info", label: "Información" },
  { id: "grill", label: "Asador / Parrilla" },
  { id: "wifi", label: "Wi-Fi" },
  { id: "kitchen", label: "Cocina / Heladera" },
  { id: "tv", label: "TV / Streaming" },
  { id: "heating", label: "Calefacción / Hogar" },
  { id: "garden", label: "Parque / Jardín" },
  { id: "playground", label: "Juegos / Niños" },
  { id: "pets", label: "Mascotas" },
  { id: "river", label: "Río / Playa / Cercanía natural" },
  { id: "linens", label: "Ropa blanca / Sábanas" },
]);
export const FACT_ICON_IDS = Object.freeze(FACT_ICON_OPTIONS.map((option) => option.id));

export const MAX_PHOTOS = 60;
export const CONTENT_MAX_BYTES = 524288;
export const PHOTO_LIMITS = Object.freeze({
  maxInputBytes: 20 * 1024 * 1024,
  maxOutputBytes: 5 * 1024 * 1024,
  maxEdge: 2400,
  maxPixels: 80_000_000,
  inputTypes: Object.freeze(["image/jpeg", "image/png", "image/webp", "image/avif"]),
});

export const LIMITS = Object.freeze({
  brandName: 60,
  tagline: 80,
  heroTitle: 140,
  zone: 100,
  heroDescription: 400,
  priceAmount: 60,
  pricePeriod: 40,
  priceNote: 120,
  factLabel: 80,
  factDetail: 240,
  aboutTitle: 120,
  aboutBody: 1600,
  galleryTitle: 120,
  galleryIntro: 500,
  videoTitle: 100,
  videoLink: 2048,
  routeOrigin: 300,
  routeDestination: 300,
  routeUrl: 2048,
  availabilityNote: 120,
  maxPriceRows: 8,
  maxAvailabilityRanges: 366,
  equipmentTitle: 120,
  equipmentIntro: 500,
  acSpace: 80,
  bathName: 80,
  showerType: 80,
  hotWater: 80,
  itemTitle: 100,
  itemDetail: 320,
  nearbyName: 100,
  nearbyDetail: 180,
  locationTitle: 120,
  locationIntro: 500,
  contactTitle: 120,
  contactIntro: 500,
  phone: 30,
  whatsappMessage: 600,
  photoTitle: 90,
  photoDescription: 600,
  photoPath: 120,
  maxListItems: 20,
  maxPhotos: MAX_PHOTOS,
});

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_PHONE = /^[+()\d\s.\-]+$/;
const MAP_EMBED_HOSTS = new Set(["www.google.com", "google.com", "maps.google.com"]);
const MAP_LINK_HOSTS = new Set(["www.google.com", "google.com", "maps.google.com", "maps.app.goo.gl", "goo.gl"]);
const MAP_INPUT_MAX = 8192;
const MAP_QUERY_MAX = 300;
export const REFERENCE_MAP_URL = "https://maps.app.goo.gl/Qo4JvHX1frKmDHGA9";
export const NEARBY_DRAFT_PREFIX = "Borrador a verificar";
export const NEARBY_DRAFT_DETAIL = `${NEARBY_DRAFT_PREFIX} · sin distancia confirmada.`;
export const REFERENCE_LOCATION_INTRO = "La casa está en una zona residencial. Consultá la ubicación exacta y los puntos de cercanía en Google Maps.";
export const NEARBY_DRAFT_NAMES = Object.freeze([
  "Río / balneario",
  "Ruta / acceso principal",
  "Negocios / almacén / súper",
  "Centro / servicios",
]);
export const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
export const YOUTUBE_HOSTS = Object.freeze(["youtu.be", "www.youtu.be", "www.youtube.com", "youtube.com", "m.youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"]);
export const AVAILABILITY_STATUSES = Object.freeze([
  { id: "available", label: "Disponible" },
  { id: "pending", label: "Pendiente / seña" },
  { id: "booked", label: "Ocupado" },
]);
export const AVAILABILITY_STATUS_IDS = Object.freeze(AVAILABILITY_STATUSES.map((status) => status.id));
export const AVAILABILITY_LEGACY_STATUS_ALIASES = Object.freeze({ occupied: "booked" });

export function normalizeAvailabilityStatus(value) {
  const normalized = typeof value === "string" ? (AVAILABILITY_LEGACY_STATUS_ALIASES[value] ?? value) : "";
  return AVAILABILITY_STATUS_IDS.includes(normalized) ? normalized : "available";
}
export const REVIEW_STATUSES = Object.freeze({
  pending: "Pendiente",
  approved: "Aprobada",
  hidden: "Oculta",
});
export const REVIEW_STATUS_IDS = Object.freeze(Object.keys(REVIEW_STATUSES));
export const REVIEW_LIMITS = Object.freeze({
  nameMin: 2,
  nameMax: 60,
  commentMin: 5,
  commentMax: 800,
  ratingMin: 1,
  ratingMax: 5,
});
export const REVIEW_PHOTO_LIMITS = Object.freeze({
  maxFiles: 3,
  maxOutputBytes: 1_572_864,
  maxInputBytes: 20 * 1024 * 1024,
  maxEdge: 1800,
  maxPixels: 50_000_000,
  inputTypes: Object.freeze(["image/jpeg", "image/png", "image/webp"]),
});
const REVIEW_PHOTO_UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export const REVIEW_PHOTO_PATH_PATTERN = new RegExp(`^${REVIEW_PHOTO_UUID}/${REVIEW_PHOTO_UUID}\\.(jpg|png|webp)$`);

export function isValidReviewPhotoPath(value) {
  return typeof value === "string" && REVIEW_PHOTO_PATH_PATTERN.test(value);
}

/** Devuelve solo rutas con el formato exacto del bucket, sin duplicados y hasta 3. */
export function normalizeReviewPhotoPaths(value) {
  if (!Array.isArray(value)) return [];
  const paths = [];
  for (const item of value) {
    if (!isValidReviewPhotoPath(item) || paths.includes(item)) continue;
    paths.push(item);
    if (paths.length === REVIEW_PHOTO_LIMITS.maxFiles) break;
  }
  return paths;
}

/** Acepta únicamente URLs firmadas HTTPS del bucket privado de reseñas de este proyecto. */
export function safeReviewPhotoSignedUrl(value, supabaseUrl) {
  if (typeof value !== "string" || !value || typeof supabaseUrl !== "string" || !supabaseUrl) return "";
  let base;
  try {
    base = new URL(supabaseUrl);
  } catch {
    return "";
  }
  if (base.protocol !== "https:") return "";
  let url;
  try {
    url = new URL(value, base.origin);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" || url.origin !== base.origin) return "";
  if (!url.pathname.includes("/storage/v1/object/sign/review-photos/") && !url.pathname.includes("/object/sign/review-photos/")) return "";
  return url.href;
}

/** Filas orientativas para verificar: nunca incluyen distancias ni comercios confirmados. */
export function nearbyDraftSuggestions() {
  return NEARBY_DRAFT_NAMES.map((name) => ({ name, detail: NEARBY_DRAFT_DETAIL }));
}

function safeRouteOrigin(origin) {
  const text = cleanLine(origin, LIMITS.routeOrigin + 1);
  if (!text || text.length < 2 || text.length > LIMITS.routeOrigin) return "";
  if (/[<>]/.test(text) || /^[a-z][a-z0-9+.-]*:/i.test(text) || text.startsWith("//")) return "";
  return text;
}

/**
 * Acepta una URL oficial de Google Maps o un destino simple que se convierte
 * en enlace dir desde el origen de la casa. Nunca inventa origen ni coordenadas.
 */
export function resolveNearbyRouteUrl(value, origin = "") {
  const raw = cleanLine(value, LIMITS.routeUrl + 1);
  if (!raw) return { ok: true, url: "" };
  if (raw.length > LIMITS.routeUrl) return { ok: false, message: "El enlace de ruta es demasiado largo." };
  if (isAllowedMapLink(raw)) return { ok: true, url: raw };
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith("//") || /[<>]/.test(raw)) {
    return {
      ok: false,
      message: "Usá un enlace HTTPS oficial de Google Maps (google.com/maps o maps.app.goo.gl) o escribí solo el destino.",
    };
  }
  const destination = cleanLine(raw, LIMITS.routeDestination + 1);
  if (destination.length < 2 || destination.length > LIMITS.routeDestination) {
    return { ok: false, message: "El destino debe tener entre 2 y 300 caracteres." };
  }
  if (!safeRouteOrigin(origin)) {
    const originText = cleanLine(origin, LIMITS.routeOrigin + 1);
    if (originText) {
      return {
        ok: false,
        message: "El origen de la casa no es válido: usá una dirección o coordenadas, sin URL, HTML ni esquemas.",
      };
    }
    return {
      ok: false,
      message: "Para armar la ruta desde la casa, cargá primero el origen de rutas en Ubicación y mapa o pegá un enlace completo de Google Maps.",
    };
  }
  return {
    ok: true,
    url: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(cleanLine(origin, LIMITS.routeOrigin))}&destination=${encodeURIComponent(destination)}`,
  };
}

/** Extrae un ID de 11 caracteres sólo de hosts oficiales de YouTube por HTTPS. */
export function youtubeVideoId(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (YOUTUBE_ID_PATTERN.test(raw)) return raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return "";
  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.includes(host)) return "";
  const parts = url.pathname.split("/").filter(Boolean);
  let id = "";
  if (host === "youtu.be" || host === "www.youtu.be") id = parts[0] ?? "";
  else if (parts[0] === "watch") id = url.searchParams.get("v") ?? "";
  else if (["shorts", "embed", "live"].includes(parts[0])) id = parts[1] ?? "";
  return YOUTUBE_ID_PATTERN.test(id) ? id : "";
}

export function youtubeWatchUrl(id) {
  return YOUTUBE_ID_PATTERN.test(String(id ?? "")) ? `https://www.youtube.com/watch?v=${id}` : "";
}

export function youtubeEmbedUrl(id, { autoplay = true } = {}) {
  if (!YOUTUBE_ID_PATTERN.test(String(id ?? ""))) return "";
  return `https://www.youtube-nocookie.com/embed/${id}?${autoplay ? "autoplay=1&" : ""}rel=0&playsinline=1`;
}

export function isValidIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
}

function coerceAvailabilityPrices(value, forPublic) {
  const prices = listOfObjects(value)
    .slice(0, LIMITS.maxPriceRows)
    .map((item, index) => ({
      id: cleanLine(item.id, 80) || `price-${index + 1}`,
      period: cleanLine(item.period, LIMITS.pricePeriod),
      amount: cleanLine(item.amount, LIMITS.priceAmount),
      note: cleanLine(item.note, LIMITS.priceNote),
    }));
  return forPublic ? prices.filter((item) => item.period && item.amount) : prices;
}

function coerceAvailabilityRanges(value, forPublic) {
  const ranges = listOfObjects(value)
    .slice(0, LIMITS.maxAvailabilityRanges)
    .map((item, index) => ({
      id: cleanLine(item.id, 80) || `range-${index + 1}`,
      start: cleanLine(item.start, 10),
      end: cleanLine(item.end, 10),
      status: normalizeAvailabilityStatus(item.status),
      note: cleanLine(item.note, LIMITS.availabilityNote),
    }));
  if (!forPublic) return ranges;
  return ranges
    .filter((item) => isValidIsoDate(item.start) && isValidIsoDate(item.end) && item.start <= item.end)
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

export function normalizeReviewInput(input) {
  const source = input && typeof input === "object" ? input : {};
  const name = cleanLine(source.name, REVIEW_LIMITS.nameMax + 1);
  const comment = cleanText(source.comment, REVIEW_LIMITS.commentMax + 1);
  const rating = Number(source.rating);
  const errors = [];
  if (name.length < REVIEW_LIMITS.nameMin || name.length > REVIEW_LIMITS.nameMax || /[<>]/.test(name)) {
    errors.push({ field: "name", message: "Escribí tu nombre (entre 2 y 60 caracteres, sin etiquetas HTML)." });
  }
  if (!Number.isInteger(rating) || rating < REVIEW_LIMITS.ratingMin || rating > REVIEW_LIMITS.ratingMax) {
    errors.push({ field: "rating", message: "Elegí una calificación de 1 a 5 estrellas." });
  }
  if (comment.length < REVIEW_LIMITS.commentMin || comment.length > REVIEW_LIMITS.commentMax || /[<>]/.test(comment)) {
    errors.push({ field: "comment", message: "Contá tu experiencia en 5 a 800 caracteres, sin etiquetas HTML." });
  }
  return { ok: errors.length === 0, errors, review: errors.length ? null : { name, rating, comment } };
}

export function normalizeReviewRow(row) {
  if (!row || typeof row !== "object") return null;
  const name = cleanLine(row.name, REVIEW_LIMITS.nameMax);
  const comment = cleanText(row.comment, REVIEW_LIMITS.commentMax);
  const rating = Number(row.rating);
  if (name.length < REVIEW_LIMITS.nameMin || comment.length < REVIEW_LIMITS.commentMin) return null;
  if (!Number.isInteger(rating) || rating < REVIEW_LIMITS.ratingMin || rating > REVIEW_LIMITS.ratingMax) return null;
  if (!REVIEW_STATUS_IDS.includes(row.status)) return null;
  return {
    id: String(row.id ?? "").slice(0, 80),
    name,
    rating,
    comment,
    status: row.status,
    created_at: typeof row.created_at === "string" ? row.created_at.slice(0, 40) : "",
    updated_at: typeof row.updated_at === "string" ? row.updated_at.slice(0, 40) : "",
    approved_at: typeof row.approved_at === "string" ? row.approved_at.slice(0, 40) : null,
    photo_paths: normalizeReviewPhotoPaths(row.photo_paths),
  };
}

export function cleanText(value, max = 500) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

export function cleanLine(value, max = 160) {
  return cleanText(value, max).replace(/\s+/g, " ").trim();
}

export function boundedInt(value, min, max, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

export function newId(prefix = "item") {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

export function normalizeCategorySlug(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, CATEGORY_SLUG_MAX)
    .replace(/-+$/g, "");
}

export function normalizeCategoryLabel(value) {
  const label = cleanLine(value, CATEGORY_LABEL_MAX);
  if (!label || /[<>]/.test(label)) return "";
  return label;
}

export function isValidCategorySlug(value) {
  return typeof value === "string" && value.length >= 2 && value.length <= CATEGORY_SLUG_MAX && CATEGORY_SLUG_PATTERN.test(value);
}

function prettifyCategorySlug(id) {
  return String(id ?? "")
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** Normaliza la lista persistida en site_content.gallery.customCategories. */
export function normalizeCustomCategories(value) {
  const output = [];
  if (!Array.isArray(value)) return output;
  const seen = new Set(CATEGORY_IDS);
  for (const item of value) {
    if (output.length >= MAX_CUSTOM_CATEGORIES) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const id = normalizeCategorySlug(item.id);
    const label = normalizeCategoryLabel(item.label);
    if (!isValidCategorySlug(id) || !label || label.length < 2 || seen.has(id)) continue;
    seen.add(id);
    output.push({ id, label });
  }
  return output;
}

/** Categorías base + personalizadas + slugs de fotos huérfanas, sin duplicados. */
export function getGalleryCategories(customCategories = [], photos = []) {
  const output = CATEGORIES.map((category) => ({ ...category }));
  const seen = new Set(CATEGORY_IDS);
  for (const category of normalizeCustomCategories(customCategories)) {
    if (seen.has(category.id)) continue;
    seen.add(category.id);
    output.push({ ...category, base: false });
  }
  if (Array.isArray(photos)) {
    for (const photo of photos) {
      const id = photo?.category;
      if (!isValidCategorySlug(id) || seen.has(id)) continue;
      seen.add(id);
      output.push({ id, label: prettifyCategorySlug(id), base: false });
    }
  }
  return output;
}

export function categoryLabel(id, categories = CATEGORIES) {
  const list = Array.isArray(categories) && categories.length ? categories : CATEGORIES;
  return list.find((category) => category.id === id)?.label ?? (isValidCategorySlug(id) ? prettifyCategorySlug(id) : "Sin categoría");
}

export function modeLabel(id) {
  return AC_MODES.find((mode) => mode.id === id)?.label ?? "A confirmar";
}

export function formatNumber(value) {
  return new Intl.NumberFormat("es-AR").format(Number(value) || 0);
}

export function toParagraphs(text) {
  return cleanText(text, 1600)
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function isHttpsGoogleMapUrl(url) {
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    MAP_LINK_HOSTS.has(url.hostname.toLowerCase())
  );
}

/** Devuelve la URL solo si es un mapa embebible de Google Maps por HTTPS. */
export function isAllowedMapEmbed(value) {
  if (typeof value !== "string" || !value) return false;
  try {
    const url = new URL(value);
    if (!isHttpsGoogleMapUrl(url) || !MAP_EMBED_HOSTS.has(url.hostname.toLowerCase())) return false;
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (path === "/maps/embed") return true;
    return path === "/maps" && url.searchParams.get("output") === "embed";
  } catch {
    return false;
  }
}

/** Enlaces externos de mapa: solo dominios oficiales de Google Maps por HTTPS. */
export function isAllowedMapLink(value) {
  if (typeof value !== "string" || !value) return false;
  try {
    const url = new URL(value);
    if (!isHttpsGoogleMapUrl(url)) return false;
    const host = url.hostname.toLowerCase();
    if (host === "maps.google.com") return true;
    if (["www.google.com", "google.com"].includes(host)) {
      return url.pathname === "/maps" || url.pathname.startsWith("/maps/");
    }
    if (host === "maps.app.goo.gl") return url.pathname.length > 1;
    if (host === "goo.gl") return url.pathname === "/maps" || url.pathname.startsWith("/maps/");
    return false;
  } catch {
    return false;
  }
}

function decodeMapEntities(value) {
  return String(value ?? "")
    .replace(/&amp;/gi, "&")
    .replace(/&#0*38;/g, "&")
    .replace(/&#x0*26;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*34;/g, '"')
    .replace(/&#x0*22;/gi, '"')
    .replace(/&apos;|&#0*39;|&#x0*27;/gi, "'");
}

function extractIframeSrc(value) {
  const tag = String(value).match(/<iframe\b[^>]*>/i);
  if (!tag) return null;
  const attr = tag[0].match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
  if (!attr) return "";
  return decodeMapEntities(attr[1] ?? attr[2] ?? attr[3] ?? "").trim();
}

function parseCoordinatePair(value) {
  const match = String(value ?? "").match(/^\s*([+-]?\d{1,2}(?:\.\d+)?)\s*[,;]\s*([+-]?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng, text: `${lat},${lng}` };
}

function safeMapQuery(value) {
  const query = cleanLine(decodeMapEntities(String(value ?? "")), MAP_QUERY_MAX);
  if (query.length < 2 || /[<>]/.test(query)) return "";
  return query;
}

function embedUrlForQuery(query) {
  return `https://www.google.com/maps?q=${encodeURIComponent(query)}&output=embed`;
}

function linkUrlForQuery(query) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

/** Intenta construir una vista embebible a partir de coordenadas o una consulta del enlace. */
function deriveMapEmbedFromLink(url) {
  let href = url.href;
  try {
    href = decodeURIComponent(url.href);
  } catch {
    // Si hay un porcentaje mal formado, seguimos con la URL tal como la normalizó el navegador.
  }
  const coordinatePatterns = [
    /@([+-]?\d{1,2}(?:\.\d+)?),([+-]?\d{1,3}(?:\.\d+)?)/,
    /!3d([+-]?\d{1,2}(?:\.\d+)?)!4d([+-]?\d{1,3}(?:\.\d+)?)/,
  ];
  for (const pattern of coordinatePatterns) {
    const match = href.match(pattern);
    if (!match) continue;
    const coordinate = parseCoordinatePair(`${match[1]},${match[2]}`);
    if (coordinate) return embedUrlForQuery(coordinate.text);
  }
  for (const key of ["q", "query", "ll", "center", "destination"]) {
    const value = url.searchParams.get(key);
    if (!value) continue;
    const coordinate = parseCoordinatePair(value);
    if (coordinate) return embedUrlForQuery(coordinate.text);
    const query = safeMapQuery(value);
    if (query) return embedUrlForQuery(query);
  }
  for (const pattern of [/\/maps\/place\/([^/@?]+)/i, /\/maps\/search\/([^/@?]+)/i]) {
    const match = href.match(pattern);
    if (!match) continue;
    const query = safeMapQuery(match[1].replace(/\+/g, " "));
    if (query) return embedUrlForQuery(query);
  }
  return "";
}

/**
 * Acepta el código iframe de Google Maps, una URL embed, un enlace estándar o corto,
 * coordenadas o una consulta de dirección. Nunca devuelve HTML ni URLs fuera de la allowlist.
 */
export function parseGoogleMapsInput(input) {
  const raw = cleanText(String(input ?? ""), MAP_INPUT_MAX).trim();
  if (!raw) return { ok: true, embedUrl: "", link: "", input: "", kind: "empty" };

  let candidate = raw;
  let fromIframe = false;
  if (/<iframe\b/i.test(raw)) {
    const extracted = extractIframeSrc(raw);
    if (!extracted) {
      return {
        ok: false,
        message: "No encontramos un src válido dentro del iframe. Pegá el código completo de Google Maps o su enlace.",
      };
    }
    candidate = extracted;
    fromIframe = true;
  }
  candidate = decodeMapEntities(candidate).trim();

  const looksLikeUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(candidate) || candidate.startsWith("//");
  if (looksLikeUrl) {
    if (candidate.startsWith("//")) {
      return { ok: false, message: "El enlace de Google Maps debe comenzar con https://." };
    }
    let url;
    try {
      url = new URL(candidate);
    } catch {
      return { ok: false, message: "No pudimos leer ese enlace. Revisá que sea una URL completa de Google Maps." };
    }
    if (url.protocol !== "https:" || url.username || url.password || url.port) {
      return { ok: false, message: "Solo aceptamos enlaces HTTPS de Google Maps, sin usuario ni puerto." };
    }
    const host = url.hostname.toLowerCase();
    if (!MAP_LINK_HOSTS.has(host)) {
      return {
        ok: false,
        message: "Ese enlace no es de un dominio oficial de Google Maps. Pegá una URL de google.com/maps, maps.google.com o maps.app.goo.gl.",
      };
    }
    if (isAllowedMapEmbed(url.href)) {
      return { ok: true, embedUrl: url.href, link: url.href, input: url.href, kind: "embed" };
    }
    if (isAllowedMapLink(url.href)) {
      const embedUrl = deriveMapEmbedFromLink(url);
      return { ok: true, embedUrl, link: url.href, input: url.href, kind: embedUrl ? "link-embed" : "link" };
    }
    return {
      ok: false,
      message: "Ese enlace de Google no corresponde a Google Maps. Pegá una URL de google.com/maps o maps.app.goo.gl.",
    };
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    return { ok: false, message: "Ese formato no es un enlace válido. Usá una URL HTTPS de Google Maps, coordenadas o una dirección." };
  }
  if (fromIframe) {
    return { ok: false, message: "El src del iframe debe ser una URL HTTPS oficial de Google Maps." };
  }
  if (/[<>]/.test(candidate)) {
    return { ok: false, message: "No pudimos interpretar ese código. Pegá un enlace de Google Maps o el iframe completo." };
  }

  const coordinate = parseCoordinatePair(candidate);
  if (coordinate) {
    return {
      ok: true,
      embedUrl: embedUrlForQuery(coordinate.text),
      link: linkUrlForQuery(coordinate.text),
      input: coordinate.text,
      kind: "coordinates",
    };
  }
  if (/^\s*[+-]?\d{1,3}(?:\.\d+)?\s*[,;]\s*[+-]?\d{1,3}(?:\.\d+)?\s*$/.test(candidate)) {
    return {
      ok: false,
      message: "Las coordenadas deben tener la latitud entre -90 y 90 y la longitud entre -180 y 180.",
    };
  }
  const query = safeMapQuery(candidate);
  if (query) {
    return { ok: true, embedUrl: embedUrlForQuery(query), link: linkUrlForQuery(query), input: query, kind: "query" };
  }
  return {
    ok: false,
    message: "No pudimos interpretar esa ubicación. Pegá un enlace de Google Maps, coordenadas o una dirección.",
  };
}

export function normalizeWhatsApp(value) {
  return String(value ?? "")
    .replace(/\D/g, "")
    .replace(/^0+/, "")
    .slice(0, 15);
}

export function phoneDigits(value) {
  return String(value ?? "").replace(/\D/g, "");
}

export function isValidPhoneDisplay(value) {
  const phone = cleanLine(value, LIMITS.phone);
  if (!phone) return true;
  const digits = phoneDigits(phone);
  return EMAIL_PHONE.test(phone) && digits.length >= 6 && digits.length <= 15;
}

export function isValidWhatsApp(value) {
  const raw = cleanLine(String(value ?? ""), 32);
  if (!raw) return true;
  if (!/^[+()\d\s.\-]+$/.test(raw)) return false;
  const digits = normalizeWhatsApp(raw);
  return digits.length >= 8 && digits.length <= 15;
}

export function telHref(phone) {
  const cleaned = cleanLine(phone, LIMITS.phone);
  if (!cleaned || !isValidPhoneDisplay(cleaned)) return "";
  const compact = cleaned.replace(/[\s().\-]/g, "");
  return `tel:${compact}`;
}

export function whatsAppHref(whatsapp, message) {
  const digits = normalizeWhatsApp(whatsapp);
  if (!/^[1-9]\d{7,14}$/.test(digits)) return "";
  const text = cleanText(message, LIMITS.whatsappMessage) || "Hola, quisiera consultar por la casa.";
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/** Rechaza claves que nunca deben llegar al navegador (defensa en profundidad). */
export function looksLikeSecretKey(key) {
  if (typeof key !== "string") return false;
  if (key.startsWith("sb_secret_")) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload?.role === "service_role";
  } catch {
    return false;
  }
}

export function normalizePhotoRow(row, { forPublic = false } = {}) {
  if (!row || typeof row !== "object") return null;
  const title = cleanLine(row.title, LIMITS.photoTitle);
  const description = cleanText(row.description, LIMITS.photoDescription);
  const category = isValidCategorySlug(row.category) ? row.category : CATEGORY_IDS[0];
  const path = typeof row.storage_path === "string" ? row.storage_path.slice(0, LIMITS.photoPath) : "";
  const demoUrl = typeof row.demoUrl === "string" && row.demoUrl.startsWith("./assets/") ? row.demoUrl : "";
  const mobileDemoUrl =
    typeof row.mobileDemoUrl === "string" && row.mobileDemoUrl.startsWith("./assets/") ? row.mobileDemoUrl : "";
  if (forPublic && (!title || !description || (!path && !demoUrl))) return null;
  return {
    id: typeof row.id === "string" ? row.id.slice(0, 64) : String(row.id ?? ""),
    storage_path: path,
    demoUrl,
    mobileDemoUrl,
    category,
    title,
    description,
    sort_order: boundedInt(row.sort_order, 0, 1_000_000, 0),
    created_at: typeof row.created_at === "string" ? row.created_at.slice(0, 40) : "",
  };
}

export function resolvePhotoUrl(photo, config) {
  if (!photo) return "";
  if (photo.demoUrl && (photo.demoUrl.startsWith("./assets/") || photo.demoUrl.startsWith("blob:"))) return photo.demoUrl;
  if (!config?.supabaseUrl || !photo.storage_path) return "";
  const safePath = photo.storage_path;
  if (!/^[a-f0-9-]+\.(jpg|png|webp|avif)$/i.test(safePath)) return "";
  return `${config.supabaseUrl}/storage/v1/object/public/${PHOTO_BUCKET}/${encodeURIComponent(safePath)}`;
}

const lower = (value) => (typeof value === "string" ? value.toLowerCase() : "");

function listOfObjects(value) {
  return Array.isArray(value) ? value.filter((item) => item && typeof item === "object" && !Array.isArray(item)) : [];
}

function legacyFactItems(facts) {
  const countDetail = (value, singular, plural) => `${formatNumber(value)} ${value === 1 ? singular : plural}`;
  return [
    { id: "bedrooms", icon: "bed", label: "Dorm.", detail: countDetail(facts.bedrooms, "dormitorio", "dormitorios") },
    { id: "bathrooms", icon: "bath", label: "Baño", detail: countDetail(facts.bathrooms, "baño", "baños") },
    { id: "rooms", icon: "home", label: "Amb.", detail: countDetail(facts.rooms, "ambiente", "ambientes") },
    { id: "parking", icon: "car", label: "Cochera", detail: countDetail(facts.parking, "cochera", "cocheras") },
    { id: "areaM2", icon: "ruler", label: "m²", detail: `${formatNumber(facts.areaM2)} m²` },
  ];
}

export function normalizeFactItems(value) {
  const seen = new Set();
  return listOfObjects(value)
    .slice(0, LIMITS.maxListItems)
    .map((item, index) => {
      const baseId = cleanLine(item.id, 80) || `fact-${index + 1}`;
      let id = baseId;
      let suffix = 2;
      while (seen.has(id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      seen.add(id);
      return {
        id,
        icon: FACT_ICON_IDS.includes(item.icon) ? item.icon : "info",
        label: cleanLine(item.label, LIMITS.factLabel),
        detail: cleanText(item.detail, LIMITS.factDetail),
      };
    });
}

function coerceContent(raw, { forPublic = false } = {}) {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const brand = r.brand && typeof r.brand === "object" ? r.brand : {};
  const hero = r.hero && typeof r.hero === "object" ? r.hero : {};
  const facts = r.facts && typeof r.facts === "object" ? r.facts : {};
  const about = r.about && typeof r.about === "object" ? r.about : {};
  const gallery = r.gallery && typeof r.gallery === "object" ? r.gallery : {};
  const equipment = r.equipment && typeof r.equipment === "object" ? r.equipment : {};
  const location = r.location && typeof r.location === "object" ? r.location : {};
  const contact = r.contact && typeof r.contact === "object" ? r.contact : {};
  const availability = r.availability && typeof r.availability === "object" ? r.availability : {};

  const hasMapInput = Object.prototype.hasOwnProperty.call(location, "mapInput");
  const rawMapInput = cleanText(location.mapInput, MAP_INPUT_MAX);
  const rawMapEmbed = cleanLine(location.mapEmbedUrl, MAP_INPUT_MAX);
  const rawMapLink = cleanLine(location.mapLink, MAP_INPUT_MAX);

  const coerceEquipmentList = (items, kind) =>
    listOfObjects(items)
      .slice(0, LIMITS.maxListItems)
      .map((item, index) => ({
        id: cleanLine(item.id, 80) || `${kind}-${index + 1}`,
        title: cleanLine(item.title, LIMITS.itemTitle),
        detail: cleanText(item.detail, LIMITS.itemDetail),
      }));

  const normalizedFacts = {
    bedrooms: boundedInt(facts.bedrooms, 0, 30, 0),
    bathrooms: boundedInt(facts.bathrooms, 0, 30, 0),
    rooms: boundedInt(facts.rooms, 0, 60, 0),
    parking: boundedInt(facts.parking, 0, 20, 0),
    areaM2: boundedInt(facts.areaM2, 0, 5000, 0),
  };

  return {
    meta: { isDemo: r.meta?.isDemo === true },
    brand: {
      name: cleanLine(brand.name, LIMITS.brandName),
      tagline: cleanLine(brand.tagline, LIMITS.tagline),
    },
    hero: {
      title: cleanLine(hero.title, LIMITS.heroTitle),
      zone: cleanLine(hero.zone, LIMITS.zone),
      description: cleanText(hero.description, LIMITS.heroDescription),
      priceVisible: hero.priceVisible === true,
      priceAmount: cleanLine(hero.priceAmount, LIMITS.priceAmount),
      pricePeriod: cleanLine(hero.pricePeriod, LIMITS.pricePeriod),
      priceNote: cleanLine(hero.priceNote, LIMITS.priceNote),
    },
    facts: {
      ...normalizedFacts,
      items: Array.isArray(facts.items) ? normalizeFactItems(facts.items) : legacyFactItems(normalizedFacts),
    },
    about: {
      title: cleanLine(about.title, LIMITS.aboutTitle),
      body: cleanText(about.body, LIMITS.aboutBody),
    },
    gallery: {
      title: cleanLine(gallery.title, LIMITS.galleryTitle),
      intro: cleanText(gallery.intro, LIMITS.galleryIntro),
      customCategories: normalizeCustomCategories(gallery.customCategories),
    },
    videos: listOfObjects(r.videos)
      .slice(0, LIMITS.maxListItems)
      .map((item, index) => {
        const rawLink = cleanLine(item.link, LIMITS.videoLink);
        const youtubeId = youtubeVideoId(rawLink);
        return {
          id: cleanLine(item.id, 80) || `video-${index + 1}`,
          title: cleanLine(item.title, LIMITS.videoTitle),
          link: forPublic ? (youtubeId ? youtubeWatchUrl(youtubeId) : "") : rawLink,
          youtubeId,
        };
      })
      .filter((video) => !forPublic || video.youtubeId),
    reviews: {
      enabled: r.reviews?.enabled === true,
      photosEnabled: r.reviews?.photosEnabled === true,
    },
    availability: {
      enabled: availability.enabled === true,
      published: typeof availability.published === "boolean" ? availability.published : availability.enabled === true,
      prices: coerceAvailabilityPrices(availability.prices, forPublic),
      ranges: coerceAvailabilityRanges(availability.ranges, forPublic),
    },
    equipment: {
      title: cleanLine(equipment.title, LIMITS.equipmentTitle),
      intro: cleanText(equipment.intro, LIMITS.equipmentIntro),
      airConditioners: listOfObjects(equipment.airConditioners)
        .slice(0, LIMITS.maxListItems)
        .map((item, index) => ({
          id: cleanLine(item.id, 80) || `ac-${index + 1}`,
          space: cleanLine(item.space, LIMITS.acSpace),
          frigorias: boundedInt(item.frigorias, 0, 60000, 0),
          mode: AC_MODE_IDS.includes(item.mode) ? item.mode : "frio-calor",
        })),
      bathrooms: listOfObjects(equipment.bathrooms)
        .slice(0, LIMITS.maxListItems)
        .map((item, index) => ({
          id: cleanLine(item.id, 80) || `bath-${index + 1}`,
          name: cleanLine(item.name, LIMITS.bathName),
          enSuite: item.enSuite === true,
          shower: cleanLine(item.shower, LIMITS.showerType),
          hotWater: cleanLine(item.hotWater, LIMITS.hotWater),
        })),
      heating: coerceEquipmentList(equipment.heating, "heating"),
      kitchen: coerceEquipmentList(equipment.kitchen, "kitchen"),
      extras: coerceEquipmentList(equipment.extras, "extras"),
    },
    location: {
      title: cleanLine(location.title, LIMITS.locationTitle),
      intro: cleanText(location.intro, LIMITS.locationIntro),
      routeOrigin: cleanLine(location.routeOrigin, LIMITS.routeOrigin),
      mapEmbedUrl: !rawMapEmbed || !forPublic ? rawMapEmbed : isAllowedMapEmbed(rawMapEmbed) ? rawMapEmbed : "",
      mapLink: !rawMapLink || !forPublic ? rawMapLink : isAllowedMapLink(rawMapLink) ? rawMapLink : "",
      ...(forPublic ? {} : { mapInput: hasMapInput ? rawMapInput : rawMapEmbed || rawMapLink }),
      nearby: listOfObjects(location.nearby)
        .slice(0, LIMITS.maxListItems)
        .map((item, index) => ({
          id: cleanLine(item.id, 80) || `nearby-${index + 1}`,
          name: cleanLine(item.name, LIMITS.nearbyName),
          detail: cleanLine(item.detail, LIMITS.nearbyDetail),
          routeUrl: forPublic
            ? isAllowedMapLink(cleanLine(item.routeUrl, LIMITS.routeUrl))
              ? cleanLine(item.routeUrl, LIMITS.routeUrl)
              : ""
            : cleanLine(item.routeUrl, LIMITS.routeUrl),
        })),
    },
    contact: {
      title: cleanLine(contact.title, LIMITS.contactTitle),
      intro: cleanText(contact.intro, LIMITS.contactIntro),
      phone: cleanLine(contact.phone, LIMITS.phone),
      whatsapp: normalizeWhatsApp(contact.whatsapp),
      whatsappMessage: cleanText(contact.whatsappMessage, LIMITS.whatsappMessage),
    },
  };
}

/** Datos listos para la landing: cualquier URL inválida queda fuera del DOM. */
export function normalizeContent(raw) {
  return coerceContent(raw, { forPublic: true });
}

/** Estado editable del panel: conserva URLs inválidas para que el dueño pueda corregirlas. */
export function contentForAdmin(raw) {
  return coerceContent(raw, { forPublic: false });
}

/** Limpia longitudes y espacios antes de enviar el documento a guardar. */
export function prepareContentForSave(raw) {
  const content = coerceContent(raw, { forPublic: false });
  const parsed = parseGoogleMapsInput(content.location.mapInput);
  if (parsed.ok) {
    content.location.mapEmbedUrl = parsed.embedUrl;
    content.location.mapLink = parsed.link;
    content.location.mapInput = parsed.input;
  }
  content.location.nearby = content.location.nearby.map((item) => {
    const route = resolveNearbyRouteUrl(item.routeUrl, content.location.routeOrigin);
    return route.ok && route.url !== item.routeUrl ? { ...item, routeUrl: route.url } : item;
  });
  return content;
}

export function validateContent(content) {
  const errors = [];
  const add = (path, message) => errors.push({ path, message });
  const c = content && typeof content === "object" ? content : {};
  const text = (value) => (typeof value === "string" ? value.trim() : "");
  const requiredLine = (value, path, label, max) => {
    const v = text(value);
    if (!v) add(path, `${label}: completá este campo.`);
    else if (v.length > max) add(path, `${label}: usá hasta ${max} caracteres.`);
  };
  const optionalText = (value, path, label, max) => {
    const v = text(value);
    if (v.length > max) add(path, `${label}: usá hasta ${max} caracteres.`);
  };
  const intField = (value, path, label, min, max) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < min || n > max) add(path, `${label}: ingresá un entero entre ${min} y ${max}.`);
  };

  requiredLine(c.brand?.name, "brand.name", "Nombre de la casa", LIMITS.brandName);
  optionalText(c.brand?.tagline, "brand.tagline", "Bajada de marca", LIMITS.tagline);
  requiredLine(c.hero?.title, "hero.title", "Título de portada", LIMITS.heroTitle);
  requiredLine(c.hero?.zone, "hero.zone", "Zona o barrio", LIMITS.zone);
  optionalText(c.hero?.description, "hero.description", "Resumen de portada", LIMITS.heroDescription);
  if (c.hero?.priceVisible) {
    requiredLine(c.hero?.priceAmount, "hero.priceAmount", "Precio", LIMITS.priceAmount);
    optionalText(c.hero?.pricePeriod, "hero.pricePeriod", "Período del precio", LIMITS.pricePeriod);
  }
  optionalText(c.hero?.priceNote, "hero.priceNote", "Nota del precio", LIMITS.priceNote);

  intField(c.facts?.bedrooms, "facts.bedrooms", "Dormitorios", 0, 30);
  intField(c.facts?.bathrooms, "facts.bathrooms", "Baños", 0, 30);
  intField(c.facts?.rooms, "facts.rooms", "Ambientes", 0, 60);
  intField(c.facts?.parking, "facts.parking", "Cocheras", 0, 20);
  intField(c.facts?.areaM2, "facts.areaM2", "Metros cuadrados", 0, 5000);

  requiredLine(c.about?.title, "about.title", "Título de presentación", LIMITS.aboutTitle);
  requiredLine(c.about?.body, "about.body", "Descripción general", LIMITS.aboutBody);
  requiredLine(c.gallery?.title, "gallery.title", "Título de galería", LIMITS.galleryTitle);
  optionalText(c.gallery?.intro, "gallery.intro", "Introducción de galería", LIMITS.galleryIntro);
  if (c.gallery?.customCategories !== undefined) {
    if (!Array.isArray(c.gallery.customCategories)) {
      add("gallery.customCategories", "Categorías personalizadas: la lista no es válida.");
    } else {
      if (c.gallery.customCategories.length > MAX_CUSTOM_CATEGORIES) {
        add("gallery.customCategories", `Categorías personalizadas: admitimos hasta ${MAX_CUSTOM_CATEGORIES}.`);
      }
      const seenCategories = new Set(CATEGORY_IDS);
      c.gallery.customCategories.forEach((item, index) => {
        const id = typeof item?.id === "string" ? item.id : "";
        const label = typeof item?.label === "string" ? item.label : "";
        const path = `gallery.customCategories.${index}`;
        if (!isValidCategorySlug(id) || normalizeCategorySlug(id) !== id) {
          add(`${path}.id`, `Categoría ${index + 1}: el identificador no es válido.`);
        } else if (seenCategories.has(id)) {
          add(`${path}.id`, `Categoría ${index + 1}: “${id}” está repetida o reservada.`);
        }
        seenCategories.add(id);
        if (label.length < 2 || label.length > CATEGORY_LABEL_MAX || normalizeCategoryLabel(label) !== label || !normalizeCategorySlug(label)) {
          add(`${path}.label`, `Categoría ${index + 1}: el nombre debe tener entre 2 y ${CATEGORY_LABEL_MAX} caracteres, sin etiquetas HTML.`);
        }
      });
    }
  }
  requiredLine(c.equipment?.title, "equipment.title", "Título de equipamiento", LIMITS.equipmentTitle);
  optionalText(c.equipment?.intro, "equipment.intro", "Introducción de equipamiento", LIMITS.equipmentIntro);

  const listError = (list, path, label) => {
    if (!Array.isArray(list)) {
      add(path, `${label}: la lista no es válida.`);
      return false;
    }
    if (list.length > LIMITS.maxListItems) {
      add(path, `${label}: admitimos hasta ${LIMITS.maxListItems} elementos.`);
    }
    return true;
  };

  if (listError(c.facts?.items, "facts.items", "Fichas rápidas")) {
    c.facts.items.forEach((item, index) => {
      if (!FACT_ICON_IDS.includes(item?.icon)) {
        add(`facts.items.${index}.icon`, `Ficha ${index + 1}: elegí un ícono válido.`);
      }
      requiredLine(item?.label, `facts.items.${index}.label`, `Ficha ${index + 1} · etiqueta breve`, LIMITS.factLabel);
      optionalText(item?.detail, `facts.items.${index}.detail`, `Ficha ${index + 1} · detalle`, LIMITS.factDetail);
    });
  }

  const acs = c.equipment?.airConditioners;
  if (listError(acs, "equipment.airConditioners", "Aires acondicionados")) {
    acs.forEach((item, index) => {
      requiredLine(item?.space, `equipment.airConditioners.${index}.space`, `Aire ${index + 1} · ambiente`, LIMITS.acSpace);
      intField(item?.frigorias, `equipment.airConditioners.${index}.frigorias`, `Aire ${index + 1} · frigorías`, 500, 30000);
      if (!AC_MODE_IDS.includes(item?.mode)) add(`equipment.airConditioners.${index}.mode`, `Aire ${index + 1}: elegí un modo válido.`);
    });
  }

  const baths = c.equipment?.bathrooms;
  if (listError(baths, "equipment.bathrooms", "Baños")) {
    baths.forEach((item, index) => {
      requiredLine(item?.name, `equipment.bathrooms.${index}.name`, `Baño ${index + 1} · nombre`, LIMITS.bathName);
      if (typeof item?.enSuite !== "boolean") add(`equipment.bathrooms.${index}.enSuite`, `Baño ${index + 1}: indicá si es en suite.`);
      requiredLine(item?.shower, `equipment.bathrooms.${index}.shower`, `Baño ${index + 1} · ducha`, LIMITS.showerType);
      requiredLine(item?.hotWater, `equipment.bathrooms.${index}.hotWater`, `Baño ${index + 1} · agua caliente`, LIMITS.hotWater);
    });
  }

  const simpleLists = [
    ["heating", "Calefacción"],
    ["kitchen", "Cocina"],
    ["extras", "Extras"],
  ];
  for (const [key, label] of simpleLists) {
    const list = c.equipment?.[key];
    if (!listError(list, `equipment.${key}`, label)) continue;
    list.forEach((item, index) => {
      requiredLine(item?.title, `equipment.${key}.${index}.title`, `${label} ${index + 1} · título`, LIMITS.itemTitle);
      optionalText(item?.detail, `equipment.${key}.${index}.detail`, `${label} ${index + 1} · detalle`, LIMITS.itemDetail);
    });
  }

  if (c.videos !== undefined && listError(c.videos, "videos", "Videos de YouTube")) {
    c.videos.forEach((item, index) => {
      const hasAny = Boolean(text(item?.title) || text(item?.link));
      if (!hasAny) return;
      const label = `Video ${index + 1}`;
      if (!youtubeVideoId(item?.link)) {
        add(`videos.${index}.link`, `${label}: pegá un enlace HTTPS de YouTube (youtu.be, /shorts/, watch?v= o /embed/) o dejá la fila vacía.`);
      }
      optionalText(item?.title, `videos.${index}.title`, `${label} · título`, LIMITS.videoTitle);
    });
  }

  if (c.availability !== undefined) {
    const prices = c.availability?.prices;
    if (!Array.isArray(prices)) {
      add("availability.prices", "Precios: la lista no es válida.");
    } else {
      if (prices.length > LIMITS.maxPriceRows) add("availability.prices", `Precios: admitimos hasta ${LIMITS.maxPriceRows} tarifas.`);
      prices.forEach((item, index) => {
        const hasAny = Boolean(text(item?.period) || text(item?.amount) || text(item?.note));
        if (!hasAny) return;
        const label = `Tarifa ${index + 1}`;
        requiredLine(item?.period, `availability.prices.${index}.period`, `${label} · período`, LIMITS.pricePeriod);
        requiredLine(item?.amount, `availability.prices.${index}.amount`, `${label} · precio`, LIMITS.priceAmount);
        optionalText(item?.note, `availability.prices.${index}.note`, `${label} · nota`, LIMITS.priceNote);
      });
    }

    const ranges = c.availability?.ranges;
    if (!Array.isArray(ranges)) {
      add("availability.ranges", "Disponibilidad: la lista no es válida.");
    } else {
      if (ranges.length > LIMITS.maxAvailabilityRanges) add("availability.ranges", `Disponibilidad: admitimos hasta ${LIMITS.maxAvailabilityRanges} rangos.`);
      const validRanges = [];
      ranges.forEach((item, index) => {
        const start = text(item?.start);
        const end = text(item?.end);
        const note = text(item?.note);
        const status = item?.status;
        if (!start && !end && !note) return;
        const label = `Rango ${index + 1}`;
        const startOk = isValidIsoDate(start);
        const endOk = isValidIsoDate(end);
        if (!startOk) add(`availability.ranges.${index}.start`, `${label}: elegí una fecha de inicio válida.`);
        if (!endOk) add(`availability.ranges.${index}.end`, `${label}: elegí una fecha de fin válida.`);
        if (startOk && endOk && start > end) add(`availability.ranges.${index}.start`, `${label}: la fecha de inicio no puede ser posterior a la de fin.`);
        if (!AVAILABILITY_STATUS_IDS.includes(status) && status !== "occupied") {
          add(`availability.ranges.${index}.status`, `${label}: elegí “Disponible”, “Pendiente / seña” u “Ocupado”.`);
        }
        optionalText(note, `availability.ranges.${index}.note`, `${label} · nota`, LIMITS.availabilityNote);
        if (startOk && endOk && start <= end && (AVAILABILITY_STATUS_IDS.includes(status) || status === "occupied")) {
          validRanges.push({ index, start, end });
        }
      });
      for (let i = 0; i < validRanges.length; i += 1) {
        for (let j = i + 1; j < validRanges.length; j += 1) {
          const a = validRanges[i];
          const b = validRanges[j];
          if (a.start <= b.end && b.start <= a.end) {
            add(`availability.ranges.${b.index}.start`, `Rango ${b.index + 1}: sus fechas se superponen con el rango ${a.index + 1}.`);
          }
        }
      }
    }
  }

  requiredLine(c.location?.title, "location.title", "Título de ubicación", LIMITS.locationTitle);
  optionalText(c.location?.intro, "location.intro", "Introducción de ubicación", LIMITS.locationIntro);
  const routeOrigin = text(c.location?.routeOrigin);
  if (routeOrigin && !safeRouteOrigin(routeOrigin)) {
    add("location.routeOrigin", "Origen de la casa para rutas: usá una dirección o coordenadas, sin URL, HTML ni esquemas.");
  }
  if (Object.prototype.hasOwnProperty.call(c.location ?? {}, "mapInput")) {
    const parsed = parseGoogleMapsInput(c.location?.mapInput ?? "");
    if (!parsed.ok) add("location.mapInput", parsed.message);
  } else {
    const embed = text(c.location?.mapEmbedUrl);
    if (embed && !isAllowedMapEmbed(embed)) add("location.mapEmbedUrl", "Mapa: pegá una URL de Google Maps del tipo https://www.google.com/maps/embed?...");
    const mapLink = text(c.location?.mapLink);
    if (mapLink && !isAllowedMapLink(mapLink)) add("location.mapLink", "Enlace de mapa: usá una URL oficial https://google.com/maps/…");
  }
  const nearby = c.location?.nearby;
  if (listError(nearby, "location.nearby", "Puntos de cercanía")) {
    nearby.forEach((item, index) => {
      requiredLine(item?.name, `location.nearby.${index}.name`, `Lugar ${index + 1} · nombre`, LIMITS.nearbyName);
      optionalText(item?.detail, `location.nearby.${index}.detail`, `Lugar ${index + 1} · referencia`, LIMITS.nearbyDetail);
      if (text(item?.routeUrl)) {
        const route = resolveNearbyRouteUrl(item.routeUrl, routeOrigin || c.location?.routeOrigin || "");
        if (!route.ok) add(`location.nearby.${index}.routeUrl`, route.message);
      }
    });
  }

  requiredLine(c.contact?.title, "contact.title", "Título de contacto", LIMITS.contactTitle);
  optionalText(c.contact?.intro, "contact.intro", "Introducción de contacto", LIMITS.contactIntro);
  if (!isValidPhoneDisplay(c.contact?.phone)) add("contact.phone", "Teléfono: usá solo números, espacios, paréntesis, guiones o + (entre 6 y 15 dígitos).");
  if (!isValidWhatsApp(c.contact?.whatsapp)) add("contact.whatsapp", "WhatsApp: usá entre 8 y 15 dígitos, sin 0 inicial; podés incluir + y espacios.");
  if (!phoneDigits(c.contact?.phone) && !normalizeWhatsApp(c.contact?.whatsapp)) add("contact.phone", "Contacto: cargá al menos un teléfono o WhatsApp.");
  if (normalizeWhatsApp(c.contact?.whatsapp)) requiredLine(c.contact?.whatsappMessage, "contact.whatsappMessage", "Mensaje prearmado de WhatsApp", LIMITS.whatsappMessage);
  else optionalText(c.contact?.whatsappMessage, "contact.whatsappMessage", "Mensaje prearmado de WhatsApp", LIMITS.whatsappMessage);

  return errors;
}
