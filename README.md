# Sound Pad

App web móvil minimalista con botones personalizables (color, audio y volumen).

## Abrir directamente en el móvil (fichero estático)

La app está preparada para abrirse directamente desde el navegador del móvil sin servidor:

1. Copia toda la carpeta del proyecto al móvil (por cable, Drive, correo, etc.).
2. Abre el archivo `index.html` con el navegador del móvil (Chrome, Safari, Firefox, etc.).

No usa recursos externos ni módulos ES: funciona como archivos estáticos locales.

## Archivos necesarios

Para el modo “abrir archivo directo”, lleva estos archivos juntos en la misma carpeta:

- `index.html`
- `styles.css`
- `icons.js`
- `app.js`

Los archivos `manifest.webmanifest`, `sw.js` e `icons/` se mantienen por compatibilidad, pero no son necesarios para abrirla como fichero estático.

## Funciones

- Crear botones con nombre, color y volumen.
- Subir un audio por botón.
- Pulsar un botón para reproducir su audio.
- Editar o eliminar botones.
- Guardado local en el dispositivo/navegador mediante IndexedDB.

## Nota sobre “instalar” la app

La instalación como PWA (“Añadir a pantalla de inicio” con comportamiento de app instalada) normalmente requiere servirla por **HTTP/HTTPS**. Si la abres como `file://`, la app funciona, pero la instalación PWA puede no estar disponible según el navegador.
