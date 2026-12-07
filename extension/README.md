# CifraLock para Chrome · 0.3.0

Extensión Manifest V3 independiente dentro del repositorio del frontend. El build predeterminado sigue conectándose a `http://localhost:4000` con cuentas **locales**. El build de producción se conecta a `https://backend-gestion-contrasena-production.up.railway.app` y abre la web `https://www.cifralock.com`. No modifica el backend ni las variables del despliegue web.

## Producción y Chrome Web Store

```powershell
npm run build:production
powershell -NoProfile -File .\package-production.ps1
```

Carga `dist-production` para probar con tu cuenta de producción. `dist` conserva la edición DEV; ambas carpetas son generadas y se excluyen de Git. El paquete de tienda se crea en `release/cifralock-0.3.0-production.zip`. Incluye solo archivos de la extensión, sin dependencias, pruebas ni variables de entorno. Producción muestra el nombre **CifraLock** y solicita acceso automático solo a sitios HTTPS.

Consulta la [guía de publicación](store/publication.md) y la [ficha preparada](store/listing-es.txt). La política pública está en `/extension-privacy.html`, bajo responsabilidad de RPE SOFTWARE. **Preparar el ZIP o desplegar la web no equivale a publicar en Chrome Web Store**: se necesita una cuenta de editor y la revisión de Google.

## Preparar y cargar

Con las dependencias del frontend instaladas (`npm ci` desde su carpeta):

```powershell
cd C:\Portafolio\No-Sap\Cifralock\frontend-gestion-contrasena\extension
npm run build
```

1. Inicia el backend local con `npm run dev` desde `backend-gestion-contrasena`. Para preparar la base, consulta `docs/desarrollo-local.md` de ese repositorio.
2. Inicia la web local en otra terminal si necesitas crear una cuenta o agregar registros.
3. En Chrome abre `chrome://extensions` y activa **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y selecciona la carpeta `C:\Portafolio\No-Sap\Cifralock\frontend-gestion-contrasena\extension\dist`.
5. Fija **CifraLock · DEV** en la barra de herramientas con el icono de la chincheta.
6. Abre una página de acceso y selecciona el campo de usuario o contraseña. Aparece **Desbloquear CifraLock**; púlsalo para abrir el panel seguro e iniciar sesión con tu cuenta local. También puedes usar el icono.
7. Cierra el panel y selecciona de nuevo el campo. Elige una cuenta sugerida para completar usuario y contraseña. También puedes pulsar **Flecha abajo** y **Enter**. **Escape** cierra las sugerencias.

Después de modificar la extensión, ejecuta otra vez `npm run build` y pulsa **Recargar** en su tarjeta de `chrome://extensions`. Recarga también las páginas de acceso que ya estaban abiertas para cargar el nuevo detector. La carpeta `dist` es generada y no se versiona; no cargues la carpeta `src`.

Esta versión necesita **Chrome 127 o posterior**. En **Detalles → Acceso al sitio**, permite el acceso en los sitios donde quieras ver sugerencias; para mostrarlas sin pulsar el icono, el acceso no puede estar limitado a «Al hacer clic». Chrome puede pedir confirmar los permisos nuevos al actualizar.

## Funciones incluidas

- Inicio de sesión con contraseña maestra y descifrado compatible con la web. El build reutiliza `src/lib/crypto.ts`, sin duplicar el algoritmo.
- Búsqueda por nombre, usuario y URL; filtro del sitio actual; copia de usuario o contraseña.
- Sugerencias al enfocar los campos de acceso, incluidas páginas que insertan el formulario dinámicamente. Solo se completan al seleccionar una cuenta con clic o teclado; enfocar el campo no entrega contraseñas.
- Autocompletado en el documento principal, con coincidencia exacta de origen: protocolo, host y puerto. Una URL sin protocolo se interpreta como HTTPS. HTTP solo se permite para loopback local.
- No se rellenan formularios ambiguos, con varias contraseñas, campos nuevos, campos ocultos ni formularios cuya acción apunta a otro origen. No se envía el formulario.
- Bloqueo manual y después de 5 minutos sin usar una credencial. Las consultas automáticas de sugerencias no prolongan la sesión. Cerrar el panel conserva temporalmente la sesión; cerrar el navegador, recargar o deshabilitar la extensión la descarta.

## Datos y permisos

La contraseña maestra no se envía al servidor. Se transmite el hash de autenticación como en la web; el token se usa solo para descargar los registros cifrados. La contraseña maestra, el token y las claves no se guardan. Para sugerir cuentas después de cerrar el panel, los registros descifrados permanecen temporalmente en `chrome.storage.session`, en memoria y limitado explícitamente a `TRUSTED_CONTEXTS`. No se usa `storage.local`, `storage.sync`, localStorage ni archivos para guardar credenciales. El bloqueo elimina la sesión; JavaScript no garantiza borrado físico inmediato de memoria.

Permisos: `activeTab` y `scripting` para completar tras elegir una cuenta; `clipboardWrite` para copiar; `storage` para la sesión en memoria; `alarms` para bloquear al vencer. El detector necesita acceso a páginas HTTPS y a localhost/127.0.0.1 para mostrar sugerencias sin abrir el icono. No procesa iframes ni se comunica mediante mensajes de la página. El script del sitio solo recibe nombres y usuarios coincidentes; el servicio de la extensión valida origen, pestaña y documento antes de inyectar la credencial seleccionada. Las contraseñas no se incluyen en las respuestas de sugerencias.

Chrome aplica el permiso de host a todos sus puertos; las peticiones al backend y la CSP de la extensión siguen limitadas a `http://localhost:4000`. No requiere cambiar CORS del backend: la petición sale del contexto de extensión con autenticación Bearer, sin cookies. Referencias: [storage.session](https://developer.chrome.com/docs/extensions/reference/api/storage) y [action.openPopup](https://developer.chrome.com/docs/extensions/reference/api/action#method-openPopup).

Copiar deja el dato en el portapapeles del sistema; cerrar/bloquear no lo borra. La extensión no pide permiso para leer el portapapeles. Al autocompletar, el sitio recibe la credencial seleccionada.

## Validación

```powershell
npm test
# Solo para las pruebas de navegador:
npm ci
npx playwright install chromium
npm run test:browser
npm run test:browser:production
```

Las pruebas usan credenciales ficticias y respuestas de API simuladas. No leen cuentas ni datos reales. Las pruebas de navegador cargan una copia de la extensión en Chromium aislado, conectada a un servidor HTTP de pruebas en un puerto aleatorio. Verifican descifrado, errores, búsqueda, copia simulada, sugerencias desde el campo, desbloqueo desde la página, relleno por teclado, formularios dinámicos, restricciones de origen, bloqueo, expiración y reapertura del panel. Se simulan la selección de pestaña para el panel automatizado y el portapapeles; el detector, el servicio de fondo, la red y la inyección son reales. Las capturas se guardan en `test-results`.

Para una prueba manual, crea en tu bóveda local una contraseña con la URL exacta de la página de acceso (por ejemplo, `https://www.lingq.com/es/accounts/login/` si esa es la dirección que muestra Chrome). Desbloquea y cierra el panel: al enfocar el campo debe aparecer la cuenta, sin que el formulario se envíe. Cambia a otro dominio y comprueba que esa cuenta no aparezca. Prueba también **Bloquear**, esperar cinco minutos, cerrar y volver a abrir el panel, una contraseña maestra incorrecta y un backend detenido.

## Alcance de esta entrega

Solo consulta y rellena registros de tipo contraseña. La creación/edición, carpetas, notas, passkeys, recuperación y renovación de datos se gestionan en la web. Para refrescar la lista, bloquea y vuelve a entrar. No rellena iframes, Shadow DOM ni accesos de múltiples pasos en esta versión. Chrome restringe páginas internas y determinadas páginas de su tienda.

La compilación de producción y sus materiales están preparados para el proceso de publicación; no implican que el elemento haya sido enviado o aprobado por Google. Las pruebas de producción cargan el paquete sin alterar sus hosts ni su CSP y simulan las respuestas de autenticación sobre HTTPS con datos ficticios. Antes del envío, el titular debe validar una sesión real y completar el registro de editor.
