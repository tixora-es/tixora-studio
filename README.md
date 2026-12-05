# Tixora Studio (local)

Aplicación local, sin login, para Windows, macOS y Linux. Requisito: Node 22.12 o superior.

    npm run setup
    npm start

La consola muestra la URL (solo 127.0.0.1; el puerto se elige al azar la primera vez y se reutiliza).
Si el puerto guardado lo ocupa otro programa: `npm start -- --new-port`.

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

Estructura: `server/` (API y servidor web), `web/` (interfaz React), `engine/` (contrato de diseños y, más adelante, render),
`scripts/` (instalación y arranque en Node, sin bash).

## Carpeta de diseños

`<carpeta>/<id>/diseno.json` (formato `tixora-diseno/1`) con `fuentes/`, `audio/`, `marca/` y `muestras/`. El nombre de la
carpeta debe coincidir con el `id`. Las rutas son relativas, con `/`, y no pueden salir de la carpeta del diseño (tampoco
con enlaces). Nada de la carpeta se ejecuta y los SVG se sanean antes de mostrarse. En Windows no se admiten rutas de red.
