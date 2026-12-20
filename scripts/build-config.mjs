import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");

function fail(message) {
  console.error(`\n[build] ${message}\n`);
  process.exit(1);
}

const envFile = join(root, ".env.local");
if (existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile);
  } catch {
    fail("No se pudo leer .env.local. Revisá que tenga el formato CLAVE=valor.");
  }
}

const env = process.env;
const urlInput = String(env.SUPABASE_URL ?? "").trim();
const keyInput = String(env.SUPABASE_PUBLISHABLE_KEY ?? "").trim();
const isDeployment = env.VERCEL === "1" || Boolean(env.VERCEL_ENV);
const allowDemoBuild = env.ALLOW_DEMO_BUILD === "1";

function validateUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail("SUPABASE_URL no es una URL válida.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    fail("SUPABASE_URL debe ser una URL HTTPS de Supabase, sin usuario ni puerto.");
  }
  if (!url.hostname.endsWith(".supabase.co") || url.hostname === "supabase.co") {
    fail("SUPABASE_URL debe corresponder a un proyecto de Supabase (*.supabase.co).");
  }
  if (url.pathname !== "/" && url.pathname !== "") {
    fail("SUPABASE_URL no debe incluir una ruta. Usá solo https://tu-proyecto.supabase.co");
  }
  return url.origin;
}

function validatePublicKey(value) {
  if (value.startsWith("sb_secret_")) fail("La clave entregada es secreta. Usá la publishable/anon y rotala si se expuso.");
  if (!/^[A-Za-z0-9._-]+$/.test(value) || value.length < 20 || value.length > 1200) {
    fail("SUPABASE_PUBLISHABLE_KEY no tiene un formato reconocible como clave pública.");
  }
  if (value.startsWith("sb_publishable_")) return;

  const parts = value.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      if (payload?.role === "service_role") {
        fail("La clave entregada es service_role. Nunca debe usarse en el cliente; rotala si se expuso.");
      }
      if (payload?.role === "anon") return;
    } catch {
      // cae al mensaje de formato
    }
  }
  fail("SUPABASE_PUBLISHABLE_KEY debe ser una clave publishable o la antigua clave anon.");
}

let supabaseUrl = "";
let supabaseKey = "";
let demo = true;

if (!urlInput && !keyInput) {
  if (isDeployment && !allowDemoBuild) {
    fail(
      "Faltan SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY en Vercel. Configuralas en Project Settings → Environment Variables y volvé a desplegar. El build de producción no publica una demo por accidente.",
    );
  }
  console.log("[build] Sin Supabase: se generó la landing de demostración local (no persiste cambios).");
} else {
  if (!urlInput || !keyInput) {
    fail("Configuración incompleta: cargá SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY juntas.");
  }
  supabaseUrl = validateUrl(urlInput);
  validatePublicKey(keyInput);
  supabaseKey = keyInput;
  demo = false;
}

const requiredSources = ["index.html", "admin.html", "css", "js", "assets"];
for (const name of requiredSources) {
  if (!existsSync(join(root, name))) fail(`Falta el archivo o carpeta requerido: ${name}`);
}
if (resolve(dist) !== join(root, "dist")) fail("La carpeta de salida no es la esperada.");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const name of requiredSources) {
  cpSync(join(root, name), join(dist, name), { recursive: true });
}

const config = { supabaseUrl, supabaseKey, demo };
const serialized = JSON.stringify(config)
  .replace(/</g, "\\u003c")
  .replace(/\u2028/g, "\\u2028")
  .replace(/\u2029/g, "\\u2029");
const output = [
  "/* Archivo generado por scripts/build-config.mjs. No editar ni versionar. */",
  `globalThis.__CASA_CONFIG__ = Object.freeze(${serialized});`,
  "",
].join("\n");
writeFileSync(join(dist, "js", "config.js"), output, "utf8");

console.log(`[build] Listo: ${dist}`);
console.log(`[build] Modo: ${demo ? "demostración local (sin persistencia)" : "Supabase configurado"}`);
