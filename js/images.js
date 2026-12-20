import { PHOTO_LIMITS } from "./schema.js";

const ALLOWED = new Set(PHOTO_LIMITS.inputTypes);
const MIME_ALIASES = new Map([
  ["image/jpg", "image/jpeg"],
  ["image/pjpeg", "image/jpeg"],
]);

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

export async function validateImageFile(file) {
  if (!(file instanceof Blob)) return { ok: false, code: "unreadable" };
  if (file.size === 0) return { ok: false, code: "empty" };
  if (file.size > PHOTO_LIMITS.maxInputBytes) return { ok: false, code: "too_large" };
  const declared = normalizeType(file.type);
  if (!ALLOWED.has(declared)) return { ok: false, code: "type" };

  let head;
  try {
    head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  } catch {
    return { ok: false, code: "unreadable" };
  }
  const detected = sniffImageMime(head);
  if (!detected) return { ok: false, code: "mismatch" };
  if (detected !== declared) return { ok: false, code: "mismatch" };

  let decoded;
  try {
    decoded = await decodeImage(file);
  } catch {
    return { ok: false, code: "decode" };
  }
  try {
    if (!decoded.width || !decoded.height) return { ok: false, code: "decode" };
    if (decoded.width * decoded.height > PHOTO_LIMITS.maxPixels) return { ok: false, code: "too_many_pixels" };
    return { ok: true, mime: detected, width: decoded.width, height: decoded.height };
  } finally {
    decoded.close?.();
  }
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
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
