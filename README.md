# Casa Los Talas · landing boutique y panel privado

Base estática, mobile-first y sin framework para mostrar una casa en alquiler y administrarla desde el teléfono. El frontend se publica en **Vercel**; los textos, las fotos y la autenticación viven en **Supabase**.

## Qué incluye

- **Landing pública (`/`)**: portada con foto de tapa, zona, ficha rápida, textos, precio opcional, filtros por ambiente, carrusel horizontal con título y descripción por foto, visor a pantalla completa con swipe y teclado, equipamiento estructurado, mapa de Google Maps, puntos de cercanía, contacto directo, copiar teléfono y WhatsApp flotante.
- **Panel del dueño (`/admin`)**: acceso con Supabase Auth, sin alta pública. Permite editar todos los textos, el precio opcional y la ficha rápida; subir fotos desde la cámara o la galería, reemplazarlas, cambiar categoría, título y descripción, reordenarlas, elegir portada y eliminarlas. Incluye vista de demostración local del panel.
- **Equipamiento estructurado**: cada aire acondicionado guarda ambiente, frigorías y modo (frío, calor o ambos); cada baño guarda nombre, si es en suite, tipo de ducha y agua caliente.
- **Seguridad**: RLS en todas las tablas, escritura del contenido solo mediante RPC con control de versión, límites de tipo y peso en Storage, CSP y cabeceras en Vercel, render con `textContent` y validación de URLs.

> La demo usa fotos, textos y un teléfono ficticios. Se identifican mediante la franja «Contenido de demostración». Desactivá el aviso y cargá los datos reales antes de publicar.

## Estructura

```text
index.html                         Landing pública
admin.html                         Acceso y panel privado
css/tokens.css                     Colores, tipografía, espacio, foco y movimiento
css/site.css / css/admin.css       Estilos de cada superficie
js/public.js / js/admin.js          Lógica de landing y panel
js/schema.js                       Validación, normalización y reglas de datos
js/demo.js                         Contenido y fotos de muestra
js/images.js                       Validación binaria, re-codificación y reducción
js/icons.js / js/dom.js            Iconos SVG y helpers de DOM seguros
js/vendor/                         @supabase/supabase-js 2.120.1 + licencia MIT
assets/img/demo/                   Fotos de muestra optimizadas en WebP
assets/img/favicon.svg             Isotipo
assets/fonts/                      Bodoni Moda y Manrope autoalojadas + OFL
assets/CREDITS.md                  Fuentes y licencias de los activos
scripts/build-config.mjs           Copia los estáticos a dist/ y genera la config pública
supabase/migrations/               Esquema SQL, RLS, RPC y políticas de Storage
vercel.json                        Build, rewrite /admin, CSP y cabeceras
.env.example                       Nombres de variables, sin valores reales
package.json                       Script de build; sin dependencias de runtime
```

## Dirección visual

“Un cuaderno de casa”: papel hueso `#FAF9F6`, carbón `#1F2421` y un único acento oliva `#4E6038`. Bodoni Moda para títulos, Manrope para textos y una ficha de datos que se superpone al borde inferior de la portada. La galería se recorre como un *lookbook*; el equipamiento usa una sección oscura con filas tipográficas y el contacto una tarjeta verde bosque con un arco de línea. No hay degradados decorativos, vidrio ni animaciones de entrada por bloque. Todo movimiento respeta `prefers-reduced-motion`.

Los tokens están en `css/tokens.css`. El foco visible usa contraste AA y los controles táctiles miden al menos 44 px. Los textos de la landing se crean con nodos y `textContent`; las URLs de imágenes y mapas se validan antes de llegar al DOM.

## Desarrollo local

Requisitos: Node `>=20.12` y Python 3 (o cualquier servidor estático) para previsualizar. No hace falta instalar dependencias.

```powershell
cd "C:\Users\Usuario\Desktop\nelson casa"
npm run build
python -m http.server 4173 -d dist
```

Abrir `http://127.0.0.1:4173/` y `http://127.0.0.1:4173/admin.html?demo=1`.

Sin variables de entorno, el build genera una **demostración local**: la landing funciona con contenido de muestra y el panel se abre con `?demo=1`, pero los cambios solo viven en esa pestaña y no se persisten. Para conectar Supabase:

1. Copiar `.env.example` a `.env.local`.
2. Completar `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` con los datos del proyecto.
3. Ejecutar `npm run build` y volver a abrir el panel en `/admin.html`.

`.env.local` está ignorado por Git. Solo se usan claves públicas de cliente (publishable o la antigua anon). **Nunca** cargues `SUPABASE_SERVICE_ROLE_KEY` en el navegador, en Vercel ni en Git. El build rechaza claves con forma de `service_role` o `sb_secret_`.

## Configurar Supabase

1. Crear un proyecto en Supabase.
2. En **SQL Editor**, ejecutar completo `supabase/migrations/202612200001_initial_schema.sql`. Crea `owner_users`, `site_content`, `photos`, las funciones `is_casa_owner`, `save_site_content` y `reorder_photos`, el bucket `property-photos` y todas las políticas.
3. En **Authentication → Providers → Email**, desactivar la opción de permitir nuevos registros (`Allow new users to sign up`) y mantener el proveedor de correo activo. No hay ningún formulario de registro en la app.
4. En **Authentication → Users**, crear manualmente un único usuario con correo y contraseña; confirmar el correo si el panel lo pide.
5. En SQL Editor, habilitar ese usuario como dueño (reemplazar el correo de ejemplo):

   ```sql
   insert into public.owner_users (user_id)
   select id from auth.users where email = 'tu-correo@ejemplo.com';
   ```

   Verificar después: `select * from public.owner_users;`. Si se cambia de cuenta, borrar la fila anterior e insertar la nueva. No crear políticas públicas sobre `owner_users`.
6. En **Project Settings → API**, copiar la URL del proyecto y la clave **publishable** (o la antigua clave anon, nunca `service_role`).
7. Completar `.env.local` y ejecutar `npm run build`. El panel real queda en `http://127.0.0.1:4173/admin.html`.

La primera vez que se abre el panel con la base vacía, carga un contenido inicial de ejemplo sin publicar. Al guardar, se crea el registro único de `site_content`. La landing no inventa datos si la base está vacía: muestra un estado «La casa está tomando forma».

### Fotos

- Desde **Galería → Agregar foto** se elige una imagen del dispositivo. En el celular, el selector permite cámara o galería.
- El cliente acepta JPEG, PNG, WebP o AVIF de hasta **20 MB**, comprueba MIME, extensión del contenido (firma binaria) y dimensiones, y vuelve a codificar la imagen en WebP (JPEG como respaldo) con un lado máximo de **2400 px**. El archivo final no puede superar **5 MB**.
- El bucket también limita MIME y tamaño. Se rechazan SVG y otros formatos con contenido activo. Se eliminan metadatos al recodificar.
- Cada archivo se guarda con un UUID; los reemplazos usan una ruta nueva y limpian la anterior. La primera foto de la lista (orden 0) es la portada de la landing.
- El orden y la portada se guardan en el mismo momento mediante `reorder_photos(id[])`. Si se elimina una foto, primero se quita de la galería y después se intenta borrar el objeto de Storage. Si falla la limpieza, el panel lo avisa.
- Límite del panel: **60 fotos** y **20 elementos** por lista de equipamiento/cercanía.

### Mapa

En Google Maps: **Compartir → Insertar un mapa → Copiar HTML**, y pegar solo la URL del `src` en «URL para incrustar el mapa». Se aceptan únicamente URLs HTTPS de `google.com`, `www.google.com` o `maps.google.com` con formato de mapa embebido (`/maps/embed` o `/maps?...output=embed`). El enlace externo admite además `maps.app.goo.gl` y `goo.gl/maps`. Cualquier otra URL se rechaza y no se inserta en el DOM.

## Desplegar en Vercel

1. Crear un repositorio vacío en GitHub y subir este proyecto (comandos al final).
2. En Vercel: **Add New → Project → Import Git Repository**. El proyecto se detecta como estático; `vercel.json` define el build y la salida.
3. En **Environment Variables**, agregar para Production (y Preview si se desea):
   - `SUPABASE_URL` = `https://TU-PROYECTO.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY` = tu clave publishable/anon
4. Deploy. Vercel ejecuta `node scripts/build-config.mjs`, que copia la aplicación a `dist/` y genera `dist/js/config.js` solo con la URL y la clave pública.
5. Probar `/`, `/admin`, el inicio de sesión, una edición de texto y una foto desde el celular. La landing refleja los cambios al recargar; no hace falta redeploy ni hay actualización en tiempo real entre pestañas abiertas.
6. Opcional: asignar dominio en **Settings → Domains**, y activar **Deployment Protection** solo para previews, no para producción.

Si en Vercel faltan las dos variables, el build de producción falla a propósito para no publicar una demo por accidente. Para una demo explícita en Vercel se puede crear `ALLOW_DEMO_BUILD=1`; en ese caso no hay acceso real al panel y los cambios no se guardan.

## Seguridad y operación

- **RLS activa** en `site_content`, `photos`, `owner_users` y las políticas de `storage.objects`. El público (rol anon) solo puede leer contenido y fotos. Insertar, actualizar o borrar requiere una sesión autenticada cuyo UUID figure en `owner_users`.
- `site_content` no concede DML directo: se guarda con `save_site_content(jsonb, integer)`, que valida al dueño y la versión esperada (`version_conflict` si otra pestaña guardó antes).
- `is_casa_owner()` es `security definer`, con `search_path` vacío y ejecución solo para `authenticated`. `owner_users` no tiene políticas de lectura pública.
- **XSS**: los textos del panel nunca se interpretan como HTML; se insertan con `textContent`/nodos. Las URLs se validan por protocolo, host y forma antes de asignarse. La CSP no permite scripts inline, orígenes externos de script ni objetos embebidos.
- **Secretos**: `.env*` está ignorado salvo `.env.example`; `dist/`, `.vercel/` y `.review/` también. No hay claves reales en este repositorio. Si una clave secreta llegara a exponerse, rotarla en Supabase y revisar los deploys de Vercel.
- **Errores**: los mensajes al usuario son genéricos y orientados a la recuperación; el detalle crudo de Supabase no se muestra en la interfaz.
- **Cabeceras**: CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` y `Permissions-Policy`; `/admin` y `/admin.html` llevan `X-Robots-Tag: noindex`.
- **Google Maps** se carga como iframe de solo lectura desde el dominio permitido; no se le pasan datos privados.
- **Privacidad**: las fotos se recodifican en el dispositivo, lo que descarta EXIF y datos de ubicación antes de subirlas. No se incluyen analítica, píxeles publicitarios ni cookies de terceros.

### Fuera de alcance en esta base

No hay reservas, pagos, calendario de disponibilidad, registro de huéspedes, múltiples casas, usuarios públicos ni edición colaborativa. Tampoco hay envío de correos transaccional propio: el restablecimiento de contraseña se hace desde Supabase. La actualización de la landing es al recargar, no por WebSocket.

## Pruebas manuales recomendadas

- Landing a 360, 390, 768 y 1440 px: sin scroll horizontal, con la ficha rápida completa y la galería usable con teclado y swipe.
- Filtros de galería y visor: abrir, recorrer con flechas, cerrar con Escape, restaurar foco.
- Panel en móvil: editar un título, guardar, recargar; subir una foto, cambiar categoría, reordenar y usar como portada; intentar un archivo no permitido; eliminar una foto.
- Seguridad: con la clave pública, confirmar que un `POST/PATCH/DELETE` directo a `site_content` o `photos` y un upload anónimo a Storage son rechazados; comprobar que `<img src=x onerror=...>` se ve como texto en la landing.
- Vercel: `/admin` carga el panel, las cabeceras aparecen en la respuesta y no hay claves privadas en el bundle.

## Repositorio y comandos Git

Remoto: `https://github.com/turnos-gadu/casa-los-talas.git` (rama `main`). Para una copia nueva del proyecto:

```powershell
cd "C:\Users\Usuario\Desktop\nelson casa"
git init -b main
git status --short
git add .
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/turnos-gadu/casa-los-talas.git
git push -u origin main
```

Antes de `git add`, revisar que `git status --short` no muestre `.env.local`, `dist/`, `.review/` ni archivos ajenos. Después del primer push, conectar el repositorio en Vercel y cargar las variables de entorno indicadas arriba. Los comandos no incluyen credenciales; GitHub puede pedir autenticación mediante Git Credential Manager o tu método habitual. Si el repositorio ya existe localmente con `origin`, no vuelvas a ejecutar `git init` ni `git remote add`.
