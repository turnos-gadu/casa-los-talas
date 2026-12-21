import { PHOTO_LIMITS, REVIEW_PHOTO_LIMITS } from "./schema.js";

const ALLOWED = new Set(PHOTO_LIMITS.inputTypes);
const MIME_ALIASES = new Map([
  ["image/jpg", "image/jpeg"],
  ["image/pjpeg", "image/jpeg"],
]);

/** Proporciones de recorte disponibles en el editor. */
export const PHOTO_CROP_ASPECTS = Object.freeze([
  Object.freeze({ id: "3:4", label: "Vertical 3:4", shortLabel: "3:4", width: 900, height: 1200 }),
  Object.freeze({ id: "4:3", label: "Horizontal 4:3", shortLabel: "4:3", width: 1200, height: 900 }),
  Object.freeze({ id: "16:10", label: "Panorámica 16:10", shortLabel: "16:10", width: 1280, height: 800 }),
  Object.freeze({ id: "1:1", label: "Cuadrada 1:1", shortLabel: "1:1", width: 1080, height: 1080 }),
  Object.freeze({ id: "free", label: "Libre (proporción original)", shortLabel: "Libre", width: 0, height: 0 }),
]);

/**
 * Encuadre del editor. El zoom se mide relativo a la escala que cubre el marco:
 * 1 es el mínimo y nunca deja fondo ni franjas; "free" conserva la proporción
 * original de cada imagen.
 */
export const PHOTO_CROP = Object.freeze({
  defaultAspect: "3:4",
  maxOutputEdge: 1200,
  previewMaxEdge: 960,
  defaultZoom: 1,
  absoluteMinZoom: 1,
  maxZoom: 3,
  zoomStep: 0.1,
  // Compatibilidad con encuadre vertical original.
  outputWidth: 900,
  outputHeight: 1200,
  previewWidth: 720,
  previewHeight: 960,
  aspect: 3 / 4,
  background: "#f3efe6",
});

function normalizeType(type) {
  const clean = String(type ?? "").toLowerCase().split(";")[0].trim();
  return MIME_ALIASES.get(clean) ?? clean;
}

function ascii(bytes, start, length) {
  let out = "";
  for (let i = start; i < start + length && i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
  return out;
}

/** Identifica el formato por su firma binaria, sin confiar en el nombre ni en el MIME declarado. */
export function sniffImageMime(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image/webp";
  if (bytes.length >= 16 && ascii(bytes, 4, 4) === "ftyp") {
    const brands = ascii(bytes, 8, Math.min(24, bytes.length - 8));
    if (brands.includes("avif") || brands.includes("avis")) return "image/avif";
  }
  return "";
}

export function describeImageError(code) {
  const messages = {
    empty: "El archivo está vacío. Elegí otra imagen.",
    type: "Formato no permitido. Elegí una foto JPEG, PNG, WebP o AVIF.",
    mismatch: "El contenido del archivo no coincide con su tipo. Elegí otra imagen.",
    too_large: "La foto supera el límite de 20 MB. Probá con una versión más liviana.",
    too_many_pixels: "La imagen tiene una resolución demasiado grande para procesarla con seguridad.",
    decode: "No pudimos leer la imagen. Puede estar dañada o no ser compatible.",
    optimize: "No pudimos optimizar la foto por debajo de 5 MB. Probá con una imagen más liviana.",
    unreadable: "No se pudo leer el archivo seleccionado.",
  };
  return messages[code] ?? "No pudimos procesar la imagen. Intentá con otra foto.";
}

export function describeReviewPhotoError(code) {
  const messages = {
    empty: "La foto está vacía. Elegí otra imagen.",
    type: "Formato no permitido. Elegí una foto JPEG, PNG o WebP; SVG no está permitido.",
    mismatch: "El contenido de la foto no coincide con su tipo. Elegí otra imagen.",
    too_large: "La foto original supera los 20 MB. Probá con una versión más liviana.",
    too_many_pixels: "La foto tiene una resolución demasiado grande para procesarla con seguridad.",
    decode: "No pudimos leer la foto. Puede estar dañada o no ser compatible.",
    optimize: "No pudimos comprimir la foto por debajo de 1,5 MB. Probá con otra imagen.",
    unreadable: "No se pudo leer el archivo seleccionado.",
  };
  return messages[code] ?? "No pudimos procesar la foto. Intentá con otra imagen.";
}

async function decodeImage(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close?.(),
      };
    } catch {
      // Safari puede fallar con algunos formatos; probamos con <img>.
    }
  }
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    image.src = url;
  });
}

async function validateImageBeforeDecode(file, limits = PHOTO_LIMITS) {
  if (!(file instanceof Blob)) return { ok: false, code: "unreadable" };
  if (file.size === 0) return { ok: false, code: "empty" };
  if (file.size > limits.maxInputBytes) return { ok: false, code: "too_large" };
  const declared = normalizeType(file.type);
  if (!new Set(limits.inputTypes).has(declared)) return { ok: false, code: "type" };

  let head;
  try {
    head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  } catch {
    return { ok: false, code: "unreadable" };
  }
  const detected = sniffImageMime(head);
  if (!detected) return { ok: false, code: "mismatch" };
  if (detected !== declared) return { ok: false, code: "mismatch" };
  return { ok: true, mime: detected };
}

export async function validateImageFile(file, limits = PHOTO_LIMITS) {
  const header = await validateImageBeforeDecode(file, limits);
  if (!header.ok) return header;
  let decoded;
  try {
    decoded = await decodeImage(file);
  } catch {
    return { ok: false, code: "decode" };
  }
  try {
    if (!decoded.width || !decoded.height) return { ok: false, code: "decode" };
    if (decoded.width * decoded.height > limits.maxPixels) return { ok: false, code: "too_many_pixels" };
    return { ok: true, mime: header.mime, width: decoded.width, height: decoded.height };
  } finally {
    decoded.close?.();
  }
}

/**
 * Valida y entrega una fuente viva para el editor de recorte.
 * Quien la recibe debe llamar a release() al cerrar el diálogo o reemplazar la foto.
 */
export async function createCropSource(blob) {
  const header = await validateImageBeforeDecode(blob);
  if (!header.ok) return header;
  let decoded;
  try {
    decoded = await decodeImage(blob);
  } catch {
    return { ok: false, code: "decode" };
  }
  if (!decoded.width || !decoded.height) {
    decoded.close?.();
    return { ok: false, code: "decode" };
  }
  if (decoded.width * decoded.height > PHOTO_LIMITS.maxPixels) {
    decoded.close?.();
    return { ok: false, code: "too_many_pixels" };
  }
  return {
    ok: true,
    mime: header.mime,
    source: decoded.source,
    width: decoded.width,
    height: decoded.height,
    release: () => decoded.close?.(),
  };
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function getCropAspect(value) {
  const id = typeof value === "string" ? value : value?.aspect;
  return (
    PHOTO_CROP_ASPECTS.find((item) => item.id === id) ??
    PHOTO_CROP_ASPECTS.find((item) => item.id === PHOTO_CROP.defaultAspect)
  );
}

/** Elige la proporción nominal más cercana; si no coincide, conserva la original. */
export function detectCropAspect(imageWidth, imageHeight) {
  const width = Math.max(1, finiteNumber(imageWidth, 1));
  const height = Math.max(1, finiteNumber(imageHeight, 1));
  const ratio = width / height;
  let best = null;
  for (const item of PHOTO_CROP_ASPECTS) {
    if (!item.width || !item.height) continue;
    const diff = Math.abs(ratio - item.width / item.height);
    if (!best || diff < best.diff) best = { id: item.id, diff };
  }
  return best && best.diff <= 0.02 ? best.id : "free";
}

export function defaultCropState(aspect = PHOTO_CROP.defaultAspect) {
  return { zoom: PHOTO_CROP.defaultZoom, offsetX: 0, offsetY: 0, aspect: getCropAspect(aspect).id };
}

/**
 * Dimensiones del marco de salida para la proporción elegida. "free" usa la
 * proporción original de la imagen, con el lado mayor limitado a 1200 px.
 */
export function getCropFrame(imageWidth, imageHeight, crop = {}) {
  const aspect = getCropAspect(crop);
  if (aspect.width && aspect.height) {
    return { id: aspect.id, label: aspect.label, shortLabel: aspect.shortLabel, width: aspect.width, height: aspect.height };
  }
  const sourceWidth = Math.max(1, Math.round(finiteNumber(imageWidth, 1)));
  const sourceHeight = Math.max(1, Math.round(finiteNumber(imageHeight, 1)));
  const scale = Math.min(1, PHOTO_CROP.maxOutputEdge / Math.max(sourceWidth, sourceHeight));
  return {
    id: "free",
    label: aspect.label,
    shortLabel: aspect.shortLabel,
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

/**
 * El zoom 1 es la escala que cubre el marco completo para cualquier proporción.
 * No se permite bajar de allí: así la exportación nunca agrega fondos ni franjas.
 */
export function getMinCropZoom() {
  return PHOTO_CROP.absoluteMinZoom;
}

/**
 * Coordenadas del recorte en píxeles del marco de salida elegido.
 * En zoom 1 la imagen cubre el marco; el pan nunca puede dejar un borde vacío.
 */
export function getCropMetrics(imageWidth, imageHeight, crop = {}) {
  const sourceWidth = Math.max(1, finiteNumber(imageWidth, 1));
  const sourceHeight = Math.max(1, finiteNumber(imageHeight, 1));
  const frame = getCropFrame(sourceWidth, sourceHeight, crop);
  const minZoom = getMinCropZoom(sourceWidth, sourceHeight, crop);
  const zoom = Math.min(PHOTO_CROP.maxZoom, Math.max(minZoom, finiteNumber(crop.zoom, PHOTO_CROP.defaultZoom)));
  const baseScale = Math.max(frame.width / sourceWidth, frame.height / sourceHeight);
  const drawWidth = sourceWidth * baseScale * zoom;
  const drawHeight = sourceHeight * baseScale * zoom;
  const maxOffsetX = Math.abs(drawWidth - frame.width) / 2;
  const maxOffsetY = Math.abs(drawHeight - frame.height) / 2;
  const rawOffsetX = Math.min(maxOffsetX, Math.max(-maxOffsetX, finiteNumber(crop.offsetX, 0)));
  const rawOffsetY = Math.min(maxOffsetY, Math.max(-maxOffsetY, finiteNumber(crop.offsetY, 0)));
  const offsetX = rawOffsetX === 0 ? 0 : rawOffsetX;
  const offsetY = rawOffsetY === 0 ? 0 : rawOffsetY;
  const rawDrawX = (frame.width - drawWidth) / 2 + offsetX;
  const rawDrawY = (frame.height - drawHeight) / 2 + offsetY;

  return {
    zoom,
    offsetX,
    offsetY,
    drawX: rawDrawX === 0 ? 0 : rawDrawX,
    drawY: rawDrawY === 0 ? 0 : rawDrawY,
    drawWidth,
    drawHeight,
    maxOffsetX,
    maxOffsetY,
    frameWidth: frame.width,
    frameHeight: frame.height,
    aspect: frame.id,
  };
}

export function clampCropState(imageWidth, imageHeight, crop = {}) {
  const metrics = getCropMetrics(imageWidth, imageHeight, crop);
  return { zoom: metrics.zoom, offsetX: metrics.offsetX, offsetY: metrics.offsetY, aspect: metrics.aspect };
}

export function drawCroppedImage(context, source, imageWidth, imageHeight, crop, canvasWidth, canvasHeight) {
  const metrics = getCropMetrics(imageWidth, imageHeight, crop);
  const scaleX = canvasWidth / metrics.frameWidth;
  const scaleY = canvasHeight / metrics.frameHeight;
  context.save();
  context.beginPath();
  context.rect(0, 0, canvasWidth, canvasHeight);
  context.clip();
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    source,
    metrics.drawX * scaleX,
    metrics.drawY * scaleY,
    metrics.drawWidth * scaleX,
    metrics.drawHeight * scaleY,
  );
  context.restore();
}

export function renderCropPreview(canvas, source, imageWidth, imageHeight, crop) {
  if (!canvas || !source) return false;
  const frame = getCropFrame(imageWidth, imageHeight, crop);
  const scale = PHOTO_CROP.previewMaxEdge / Math.max(frame.width, frame.height);
  const previewWidth = Math.max(1, Math.round(frame.width * scale));
  const previewHeight = Math.max(1, Math.round(frame.height * scale));
  if (canvas.width !== previewWidth) canvas.width = previewWidth;
  if (canvas.height !== previewHeight) canvas.height = previewHeight;
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) return false;
  context.clearRect(0, 0, canvas.width, canvas.height);
  drawCroppedImage(context, source, imageWidth, imageHeight, crop, canvas.width, canvas.height);
  return true;
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

export async function exportCroppedImage(source, imageWidth, imageHeight, crop) {
  const frame = getCropFrame(imageWidth, imageHeight, crop);
  const { width, height } = frame;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: true });
  if (!context) return { ok: false, code: "optimize" };
  drawCroppedImage(context, source, imageWidth, imageHeight, crop, width, height);

  let output = null;
  let outputMime = "image/webp";
  const webpQualities = [0.84, 0.76, 0.68, 0.6, 0.52, 0.44, 0.36];
  for (const quality of webpQualities) {
    const blob = await canvasToBlob(canvas, "image/webp", quality);
    if (!blob || blob.type !== "image/webp") break;
    if (blob.size > 0 && blob.size <= PHOTO_LIMITS.maxOutputBytes) {
      output = blob;
      outputMime = "image/webp";
      break;
    }
  }

  if (!output) {
    const jpegCanvas = document.createElement("canvas");
    jpegCanvas.width = width;
    jpegCanvas.height = height;
    const jpegContext = jpegCanvas.getContext("2d", { alpha: false });
    if (!jpegContext) return { ok: false, code: "optimize" };
    jpegContext.fillStyle = PHOTO_CROP.background;
    jpegContext.fillRect(0, 0, width, height);
    drawCroppedImage(jpegContext, source, imageWidth, imageHeight, crop, width, height);
    for (const quality of [0.84, 0.74, 0.64, 0.54, 0.44, 0.34]) {
      const blob = await canvasToBlob(jpegCanvas, "image/jpeg", quality);
      if (blob && blob.type === "image/jpeg" && blob.size > 0 && blob.size <= PHOTO_LIMITS.maxOutputBytes) {
        output = blob;
        outputMime = "image/jpeg";
        break;
      }
    }
  }

  if (!output) return { ok: false, code: "optimize" };
  const bytes = new Uint8Array(await output.slice(0, 32).arrayBuffer());
  if (sniffImageMime(bytes) !== outputMime) return { ok: false, code: "optimize" };
  return {
    ok: true,
    blob: output,
    mime: outputMime,
    ext: outputMime === "image/webp" ? "webp" : "jpg",
    aspect: frame.id,
    width,
    height,
    bytes: output.size,
  };
}

/**
 * Valida, re-codifica y reduce la foto en el dispositivo.
 * La salida es siempre WebP (o JPEG como respaldo), con nombre aleatorio.
 */
export async function prepareImageForUpload(file) {
  const validation = await validateImageFile(file);
  if (!validation.ok) return validation;

  let decoded;
  try {
    decoded = await decodeImage(file);
  } catch {
    return { ok: false, code: "decode" };
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) return { ok: false, code: "optimize" };

    const maxEdge = PHOTO_LIMITS.maxEdge;
    let edge = maxEdge;
    let output = null;
    let outputMime = "image/webp";

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const scale = Math.min(1, edge / Math.max(validation.width, validation.height));
      const width = Math.max(1, Math.round(validation.width * scale));
      const height = Math.max(1, Math.round(validation.height * scale));
      canvas.width = width;
      canvas.height = height;
      context.clearRect(0, 0, width, height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(decoded.source, 0, 0, width, height);

      const qualities = attempt === 0 ? [0.82, 0.72, 0.62, 0.52] : [0.72, 0.6, 0.5];
      for (const quality of qualities) {
        let blob = await canvasToBlob(canvas, "image/webp", quality);
        if (blob && blob.type === "image/webp" && blob.size > 0 && blob.size <= PHOTO_LIMITS.maxOutputBytes) {
          output = blob;
          outputMime = "image/webp";
          break;
        }
        // Respaldo para navegadores sin codificación WebP: fondo opaco + JPEG.
        if (!blob || blob.type !== "image/webp") {
          context.save();
          context.globalCompositeOperation = "destination-over";
          context.fillStyle = "#FAF9F6";
          context.fillRect(0, 0, width, height);
          context.restore();
          blob = await canvasToBlob(canvas, "image/jpeg", quality);
          outputMime = "image/jpeg";
          if (blob && blob.type === "image/jpeg" && blob.size > 0 && blob.size <= PHOTO_LIMITS.maxOutputBytes) {
            output = blob;
            break;
          }
        }
      }
      if (output) break;
      edge = Math.round(edge * 0.82);
      if (edge < 960) break;
    }

    if (!output) return { ok: false, code: "optimize" };
    const finalBytes = new Uint8Array(await output.slice(0, 32).arrayBuffer());
    if (sniffImageMime(finalBytes) !== outputMime) return { ok: false, code: "optimize" };
    return {
      ok: true,
      blob: output,
      mime: outputMime,
      ext: outputMime === "image/webp" ? "webp" : "jpg",
      width: canvas.width,
      height: canvas.height,
      bytes: output.size,
    };
  } catch {
    return { ok: false, code: "optimize" };
  } finally {
    decoded.close?.();
  }
}

/**
 * Prepara una foto opcional de reseña: valida MIME + firma binaria, decodifica,
 * quita metadatos al redibujar en canvas y la reduce a un máximo de 1,5 MB.
 * La salida es WebP (o JPEG si el navegador no puede codificar WebP).
 */
export async function prepareReviewPhoto(file) {
  const header = await validateImageBeforeDecode(file, REVIEW_PHOTO_LIMITS);
  if (!header.ok) return header;
  let decoded;
  try {
    decoded = await decodeImage(file);
  } catch {
    return { ok: false, code: "decode" };
  }
  try {
    if (!decoded.width || !decoded.height) return { ok: false, code: "decode" };
    if (decoded.width * decoded.height > REVIEW_PHOTO_LIMITS.maxPixels) return { ok: false, code: "too_many_pixels" };
    const canvas = document.createElement("canvas");
    const jpegCanvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: true });
    const jpegContext = jpegCanvas.getContext("2d", { alpha: false });
    if (!context || !jpegContext) return { ok: false, code: "optimize" };

    const maxBytes = REVIEW_PHOTO_LIMITS.maxOutputBytes;
    const sourceEdge = Math.max(decoded.width, decoded.height);
    let edge = Math.min(REVIEW_PHOTO_LIMITS.maxEdge, sourceEdge);
    let output = null;
    let outputMime = "";
    let outputWidth = 0;
    let outputHeight = 0;
    let webpUnavailable = false;

    for (let attempt = 0; attempt < 8 && edge >= 1; attempt += 1) {
      const scale = Math.min(1, edge / sourceEdge);
      const width = Math.max(1, Math.round(decoded.width * scale));
      const height = Math.max(1, Math.round(decoded.height * scale));

      if (!webpUnavailable) {
        canvas.width = width;
        canvas.height = height;
        context.clearRect(0, 0, width, height);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        context.drawImage(decoded.source, 0, 0, width, height);
        for (const quality of [0.84, 0.74, 0.64, 0.54, 0.44, 0.34]) {
          const blob = await canvasToBlob(canvas, "image/webp", quality);
          if (!blob || blob.type !== "image/webp") {
            webpUnavailable = true;
            break;
          }
          if (blob.size > 0 && blob.size <= maxBytes) {
            output = blob;
            outputMime = "image/webp";
            outputWidth = width;
            outputHeight = height;
            break;
          }
        }
      }

      if (!output) {
        jpegCanvas.width = width;
        jpegCanvas.height = height;
        jpegContext.fillStyle = "#f3efe6";
        jpegContext.fillRect(0, 0, width, height);
        jpegContext.imageSmoothingEnabled = true;
        jpegContext.imageSmoothingQuality = "high";
        jpegContext.drawImage(decoded.source, 0, 0, width, height);
        for (const quality of [0.84, 0.74, 0.64, 0.54, 0.44, 0.34, 0.26]) {
          const blob = await canvasToBlob(jpegCanvas, "image/jpeg", quality);
          if (blob && blob.type === "image/jpeg" && blob.size > 0 && blob.size <= maxBytes) {
            output = blob;
            outputMime = "image/jpeg";
            outputWidth = width;
            outputHeight = height;
            break;
          }
        }
      }

      if (output) break;
      if (edge <= 320) break;
      edge = Math.round(edge * 0.8);
    }

    if (!output) return { ok: false, code: "optimize" };
    const finalBytes = new Uint8Array(await output.slice(0, 32).arrayBuffer());
    if (sniffImageMime(finalBytes) !== outputMime) return { ok: false, code: "optimize" };
    return {
      ok: true,
      blob: output,
      mime: outputMime,
      ext: outputMime === "image/webp" ? "webp" : "jpg",
      width: outputWidth,
      height: outputHeight,
      bytes: output.size,
    };
  } catch {
    return { ok: false, code: "optimize" };
  } finally {
    decoded.close?.();
  }
}
