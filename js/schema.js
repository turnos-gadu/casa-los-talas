/**
 * Contrato de datos compartido por la landing y el panel.
 * Todo lo que llega de Supabase se vuelve a normalizar antes de mostrarse.
 */

export const PHOTO_BUCKET = "property-photos";

export const CATEGORIES = Object.freeze([
  { id: "living-comedor", label: "Living & Comedor" },
  { id: "cocina", label: "Cocina" },
  { id: "dormitorios", label: "Dormitorios" },
  { id: "banos", label: "Baños" },
  { id: "exterior-patio", label: "Exterior / Patio" },
  { id: "equipamiento", label: "Equipamiento" },
]);

export const CATEGORY_IDS = Object.freeze(CATEGORIES.map((category) => category.id));
export const AC_MODES = Object.freeze([
  { id: "frio-calor", label: "Frío y calor" },
  { id: "frio", label: "Solo frío" },
  { id: "calor", label: "Solo calor" },
]);
export const AC_MODE_IDS = Object.freeze(AC_MODES.map((mode) => mode.id));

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
  aboutTitle: 120,
  aboutBody: 1600,
  galleryTitle: 120,
  galleryIntro: 500,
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

export function categoryLabel(id) {
  return CATEGORIES.find((category) => category.id === id)?.label ?? "Sin categoría";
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

/** Devuelve la URL solo si es un mapa embebible de Google Maps por HTTPS. */
export function isAllowedMapEmbed(value) {
  if (typeof value !== "string" || !value) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    if (url.port) return false;
    const host = url.hostname.toLowerCase();
    if (!["www.google.com", "google.com", "maps.google.com"].includes(host)) return false;
    if (url.pathname === "/maps/embed") return true;
    return url.pathname === "/maps" && url.searchParams.get("output") === "embed";
  } catch {
    return false;
  }
}

/** Enlaces externos de mapa: solo dominios oficiales de Google Maps por HTTPS. */
export function isAllowedMapLink(value) {
  if (typeof value !== "string" || !value) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    if (["www.google.com", "google.com", "maps.google.com"].includes(host)) {
      return url.pathname === "/maps" || url.pathname.startsWith("/maps/");
    }
    if (host === "maps.app.goo.gl") return url.pathname.length > 1;
    if (host === "goo.gl") return url.pathname === "/maps" || url.pathname.startsWith("/maps/");
    return false;
  } catch {
    return false;
  }
}

export function normalizeWhatsApp(value) {
  return String(value ?? "").replace(/\D/g, "").slice(0, 15);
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
  if (digits.length < 8) return "";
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
  const category = CATEGORY_IDS.includes(row.category) ? row.category : CATEGORY_IDS[0];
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

  const rawMapEmbed = cleanLine(location.mapEmbedUrl, 2048);
  const rawMapLink = cleanLine(location.mapLink, 2048);

  const coerceEquipmentList = (items, kind) =>
    listOfObjects(items)
      .slice(0, LIMITS.maxListItems)
      .map((item, index) => ({
        id: cleanLine(item.id, 80) || `${kind}-${index + 1}`,
        title: cleanLine(item.title, LIMITS.itemTitle),
        detail: cleanText(item.detail, LIMITS.itemDetail),
      }));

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
      bedrooms: boundedInt(facts.bedrooms, 0, 30, 0),
      bathrooms: boundedInt(facts.bathrooms, 0, 30, 0),
      rooms: boundedInt(facts.rooms, 0, 60, 0),
      parking: boundedInt(facts.parking, 0, 20, 0),
      areaM2: boundedInt(facts.areaM2, 0, 5000, 0),
    },
    about: {
      title: cleanLine(about.title, LIMITS.aboutTitle),
      body: cleanText(about.body, LIMITS.aboutBody),
    },
    gallery: {
      title: cleanLine(gallery.title, LIMITS.galleryTitle),
      intro: cleanText(gallery.intro, LIMITS.galleryIntro),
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
      mapEmbedUrl: !rawMapEmbed || !forPublic ? rawMapEmbed : isAllowedMapEmbed(rawMapEmbed) ? rawMapEmbed : "",
      mapLink: !rawMapLink || !forPublic ? rawMapLink : isAllowedMapLink(rawMapLink) ? rawMapLink : "",
      nearby: listOfObjects(location.nearby)
        .slice(0, LIMITS.maxListItems)
        .map((item, index) => ({
          id: cleanLine(item.id, 80) || `nearby-${index + 1}`,
          name: cleanLine(item.name, LIMITS.nearbyName),
          detail: cleanLine(item.detail, LIMITS.nearbyDetail),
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
  return coerceContent(raw, { forPublic: false });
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

  requiredLine(c.location?.title, "location.title", "Título de ubicación", LIMITS.locationTitle);
  optionalText(c.location?.intro, "location.intro", "Introducción de ubicación", LIMITS.locationIntro);
  const embed = text(c.location?.mapEmbedUrl);
  if (embed && !isAllowedMapEmbed(embed)) add("location.mapEmbedUrl", "Mapa: pegá una URL de Google Maps del tipo https://www.google.com/maps/embed?...");
  const mapLink = text(c.location?.mapLink);
  if (mapLink && !isAllowedMapLink(mapLink)) add("location.mapLink", "Enlace de mapa: usá una URL oficial https://google.com/maps/…");
  const nearby = c.location?.nearby;
  if (listError(nearby, "location.nearby", "Puntos de cercanía")) {
    nearby.forEach((item, index) => {
      requiredLine(item?.name, `location.nearby.${index}.name`, `Lugar ${index + 1} · nombre`, LIMITS.nearbyName);
      optionalText(item?.detail, `location.nearby.${index}.detail`, `Lugar ${index + 1} · referencia`, LIMITS.nearbyDetail);
    });
  }

  requiredLine(c.contact?.title, "contact.title", "Título de contacto", LIMITS.contactTitle);
  optionalText(c.contact?.intro, "contact.intro", "Introducción de contacto", LIMITS.contactIntro);
  if (!isValidPhoneDisplay(c.contact?.phone)) add("contact.phone", "Teléfono: usá solo números, espacios, paréntesis, guiones o + (entre 6 y 15 dígitos).");
  if (!isValidWhatsApp(c.contact?.whatsapp)) add("contact.whatsapp", "WhatsApp: usá entre 8 y 15 dígitos; podés incluir + y espacios.");
  if (!phoneDigits(c.contact?.phone) && !normalizeWhatsApp(c.contact?.whatsapp)) add("contact.phone", "Contacto: cargá al menos un teléfono o WhatsApp.");
  if (normalizeWhatsApp(c.contact?.whatsapp)) requiredLine(c.contact?.whatsappMessage, "contact.whatsappMessage", "Mensaje prearmado de WhatsApp", LIMITS.whatsappMessage);
  else optionalText(c.contact?.whatsappMessage, "contact.whatsappMessage", "Mensaje prearmado de WhatsApp", LIMITS.whatsappMessage);

  return errors;
}
