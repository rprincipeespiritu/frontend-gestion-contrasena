# Publicación de CifraLock 0.3.0

Responsable: **RPE SOFTWARE**. Soporte: **rprincipe.es@gmail.com**.

## Paquete y materiales

Desde `frontend-gestion-contrasena/extension`:

```powershell
npm test
npm run test:browser
npm run test:browser:production
powershell -NoProfile -File .\package-production.ps1
```

El ZIP es `release/cifralock-0.3.0-production.zip`, con `manifest.json` en la raíz y solo archivos ejecutables e iconos. `dist` sigue siendo DEV; `dist-production` es producción. No subas la carpeta del repositorio, archivos `.env`, dependencias ni resultados de pruebas.

La política pública debe responder correctamente en `https://www.cifralock.com/extension-privacy.html` antes del envío. La ficha está en `listing-es.txt`. La captura del autocompletado se genera en `test-results/production/inline-suggestions.png` con datos ficticios y tamaño 1280×800. El icono de tienda es `dist-production/icon-128.png`.

## Cuenta del editor — requiere al titular

1. Abre [el panel de desarrolladores](https://chrome.google.com/webstore/devconsole) con la cuenta de Google que será titular. El correo de soporte público puede ser distinto de la cuenta titular.
2. Completa el registro, acepta personalmente los acuerdos y paga la tarifa que muestre Google. Revisa bien la cuenta: su correo de desarrollador no se cambia directamente después de registrarla.
3. Configura el nombre público RPE SOFTWARE y verifica el correo de soporte. Completa las verificaciones y la autenticación de dos pasos que solicite Google.

## Prueba manual antes de enviar

1. En `chrome://extensions`, carga descomprimida `dist-production` con el modo de desarrollador habilitado. Si la versión DEV está instalada, desactívala temporalmente para evitar dos menús.
2. Inicia sesión tú mismo con una cuenta de la web de producción. No compartas tu contraseña maestra en el chat.
3. Guarda una credencial ficticia de prueba en tu bóveda para un sitio HTTPS que controles; usa la URL exacta de la página. Bloquea y vuelve a desbloquear para cargar ese registro.
4. Enfoca el campo de acceso, selecciona la cuenta y comprueba que rellena ambos campos sin enviar el formulario. En otro origen no debe proponer esa credencial.
5. Verifica el bloqueo manual, el vencimiento de cinco minutos y los enlaces a registro, bóveda, privacidad y soporte.

Las pruebas automatizadas usan cifrado real y respuestas de API ficticias. No sustituyen la comprobación manual con una cuenta real del servicio. La comprobación de conectividad pública tampoco acredita un inicio de sesión real.

## Envío

1. Crea un nuevo elemento y sube el ZIP de producción.
2. Copia la ficha y las justificaciones de `listing-es.txt`. Adjunta icono y al menos una captura del producto. Las capturas preparadas usan datos ficticios.
3. En Privacidad, declara los datos usados y los permisos, indica que no hay código remoto e introduce la URL pública de la política.
4. En instrucciones de prueba, explica el desbloqueo y el uso de las sugerencias. Si Google pide acceso de revisión, prepara una cuenta de prueba independiente con datos ficticios; nunca facilites tu bóveda personal ni incluyas credenciales de revisión en Git o en la ficha pública.
5. Revisa distribución, datos del editor y declaraciones. Envía a revisión cuando la prueba manual esté validada. El envío y el pase Git a PRD son operaciones distintas; la extensión solo estará en la tienda después de la aprobación y publicación de Google.

No existe un enlace público de instalación hasta que Google asigne el elemento y lo publique. No anuncies disponibilidad antes de verificarlo.

Referencias oficiales: [registro](https://developer.chrome.com/docs/webstore/register), [publicación](https://developer.chrome.com/docs/webstore/publish), [privacidad](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) e [imágenes](https://developer.chrome.com/docs/webstore/images).
