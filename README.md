# Tixora Studio (local)

Aplicación local, sin login, para Windows, macOS y Linux. Requisito: Node 22.12 o superior.

    npm run setup
    npm start

La consola muestra la URL (solo 127.0.0.1; el puerto se elige al azar la primera vez y se reutiliza).
Si el puerto guardado lo ocupa otro programa: `npm start -- --new-port`.

`npm run setup` descarga además el navegador de render (unos 100 MB; en Linux puede necesitar bibliotecas del sistema,
ver https://www.remotion.dev/docs/miscellaneous/linux-dependencies). El render usa Remotion, que tiene licencia propia:
https://www.remotion.dev/license.

## Primeros pasos

Al abrir la URL, la aplicación te guía y te dice qué falta:

1. **Claves.** OpenAI (platform.openai.com, apartado API keys) escribe el guion; ElevenLabs (elevenlabs.io, tu perfil, API keys) pone la voz.
2. **Carpeta de diseños.** Elige una carpeta aparte y descomprime dentro tus diseños. Si está vacía, no se puede generar.
3. **Crear.** Describe el vídeo, elige diseño y opciones, y genera. Desde la pantalla del vídeo se sigue el progreso, se cancela, se reintenta, se reproduce y se descarga.

La clave de ElevenLabs solo es imprescindible para los vídeos con voz.

## Vídeos

Cada proyecto queda en `<carpeta de diseños>/_proyectos/<id>/` (`proyecto.json`, adjuntos, guion, voz y `salidas/video-vN.mp4`).
La cola genera un vídeo cada vez y se reanuda al volver a arrancar. Al reintentar se reutilizan el guion y la voz ya pagados cuando es posible.

La interfaz usa esta API local:

| Ruta (`/api`) | Qué hace |
|---|---|
| `GET /voices` | Voces de tu cuenta de ElevenLabs |
| `POST /projects` | `{ encargo, diseno, duracionS?, voz?: { id }, musica?, subtitulos? }` |
| `PUT /projects/:id/attachments?name=` | Adjunto binario (png, jpg, webp, mp4, webm, txt, md, csv) |
| `POST /projects/:id/generate` · `/cancel` · `/retry` | Generar, cancelar, reintentar |
| `DELETE /projects/:id` | Borrar un borrador |
| `GET /projects` · `/projects/:id` · `/projects/:id/video` | Estado, progreso y descarga |

El encargo, las imágenes y textos adjuntos y la descripción del diseño se envían a OpenAI; la narración, a ElevenLabs.
El modelo de OpenAI se puede cambiar con `TIXORA_STUDIO_OPENAI_MODEL`.

## Dónde se guarda la configuración

| Sistema | Carpeta |
|---|---|
| Windows | `%APPDATA%\TixoraStudioLocal` |
| macOS | `~/Library/Application Support/TixoraStudioLocal` |
| Linux | `$XDG_CONFIG_HOME/tixora-studio-local` (por defecto `~/.config/...`) |

Se puede cambiar con la variable `TIXORA_STUDIO_CONFIG_DIR`.

## Seguridad

- Solo escucha en 127.0.0.1; valida `Host` y `Origin`; la API exige un token que cambia en cada arranque.
- Las claves se guardan cifradas (AES-256-GCM) en `secrets.json`, con la clave de cifrado en `master.key`
  en la misma carpeta y permisos solo para tu usuario. El cifrado evita exposiciones accidentales; no
  protege frente a alguien que ya pueda leer tu carpeta de usuario.
- No hay login: otros usuarios o programas del mismo equipo pueden acceder a 127.0.0.1.

## Desarrollo

    npm run typecheck
    npm test

Prueba con render real: variable `STUDIO_TEST_RENDER=1` al ejecutar `npm test`.

Estructura: `server/` (API y servidor web), `web/` (interfaz React), `engine/` (contrato Zod, composición y render),
`scripts/` (instalación y arranque en Node, sin bash).

## Carpeta de diseños

`<carpeta>/<id>/diseno.json` (formato `tixora-diseno/1`) con `fuentes/`, `audio/`, `marca/` y `muestras/`. El nombre de la
carpeta debe coincidir con el `id`. Las rutas son relativas, con `/`, y no pueden salir de la carpeta del diseño (tampoco
con enlaces). Nada de la carpeta se ejecuta y los SVG se sanean antes de mostrarse. En Windows no se admiten rutas de red.
