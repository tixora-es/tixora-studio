<p align="center">
  <img src="docs/img/cabecera.png" alt="Tixora Studio: vídeos verticales generados en tu propio equipo" width="100%">
</p>

<p align="center">
  <b>App local para crear vídeos verticales: describes lo que quieres, eliges un diseño (o dejas que la IA lo proponga) y se genera en tu ordenador.</b><br>
  Sin cuentas, sin servidor propio, sin Docker ni base de datos. Pones tus claves de OpenAI y ElevenLabs.
</p>

<p align="center">
  <img src="docs/img/terminal.png" alt="Terminal al arrancar Tixora Studio" width="720">
</p>

## Cómo funciona

1. Escribes el encargo y, si quieres, adjuntas imágenes, vídeos o textos.
2. OpenAI escribe el guion como datos validados (nunca código) y ElevenLabs pone la voz, si la pides.
3. El motor (Remotion) monta el vídeo en tu equipo con los colores, tipografías, logo y transiciones de tu diseño.

![Fotogramas de dos vídeos: maquetas 2D (arriba) y escena voxel (abajo), con los diseños de ejemplo](docs/img/fotogramas.png)

<sub>Capturas regeneradas con la versión actual, con proveedores simulados (los guiones son de prueba) y diseños ficticios de [`examples/`](examples/disenos). El render es real. Las rutas de tu carpeta se ven como `~/`. Las imágenes del editor y del diseño libre son de una versión anterior de la interfaz y no se han regenerado.</sub>

## Maquetas y estilo

Además de titulares, cifras y listas, el guion puede usar maquetas animadas (mensajes, chat, calendario, buscador, llamada, checklist, hoja de cálculo, factura, web montándose, reloj de arena y antes/después), pistas y botones con cursor, pegatinas, fondos animados e historias en bucle sin corte. Las opciones de estilo de un diseño están en [docs/estilo-diseno.md](docs/estilo-diseno.md).

## Escenas voxel

Los diseños voxel generan maquetas 3D de bloques inventadas para cada encargo (la IA las devuelve como datos, no como código). Antes de montar ves un fotograma por escena y puedes rehacer solo una. Funcionan sin tarjeta gráfica (render por software, bastante más lento que el 2D: un vídeo de 8 s puede tardar varios minutos); en Ajustes puedes elegir usar la GPU. Detalles en [docs/estilo-diseno.md](docs/estilo-diseno.md#escenas-voxel-3d-de-bloques).

| Vista previa antes de montar | Fotograma del vídeo |
|---|---|
| ![Vista previa de la escena voxel](docs/img/voxel-vista-previa.png) | ![Vídeo voxel terminado](docs/img/voxel-video.png) |

<sub>Hecho con el diseño de ejemplo `ejemplo-bloques` y una escena de prueba escrita a mano. Lo que genere el modelo real no está verificado.</sub>

## Piezas especiales

- **Carrusel panorámico ilustrado:** todas las diapositivas son ventanas de un mismo paisaje dibujado, con objetos que cruzan de una a la siguiente.
- **Clips 16:9 para cursos:** cortinilla de módulo, cartel de pausa y diagramas, desde 3 s.
- **Vídeo de fondo opcional:** un MP4 o WebM tuyo (por ejemplo un fondo 3D pre-renderizado) en la carpeta del diseño. Si no está, el fondo es liso.
- **Objetos 3D con fondo transparente:** MOV (ProRes 4444) y WebM (VP9) con canal alfa. También hay formato 1200×1200.

| Panorama (3 diapositivas) | Clip 16:9 | Fondo transparente |
|---|---|---|
| ![Carrusel panorámico](docs/img/panorama.png) | ![Cartel de pausa](docs/img/clip-16-9.png) | ![Objetos con alfa](docs/img/alfa-pagina.png) |

<sub>Diseños `ejemplo-panorama`, `ejemplo-curso` y `ejemplo-lumbre`; guiones de prueba. El vídeo de fondo no tiene captura: no se incluye ningún clip de ejemplo. Safari no muestra el alfa de VP9.</sub>

Detalles en [docs/estilo-diseno.md](docs/estilo-diseno.md#piezas-especiales).

## Gráficos sobre tu vídeo

Con un diseño marcado «con tu vídeo», subes un vídeo tuyo hablando a cámara (vertical, 4-90 s, con sonido; MP4, MOV, M4V o WebM de hasta 600 MB) y tu voz es la del vídeo: no se usa ElevenLabs. La app lo transcribe con OpenAI (tiempos por palabra), la IA decide qué gráfico entra en cada momento y el motor lo compone: titulares, tarjetas, iconos a los lados de la cabeza, pantalla partida, esquemas, contador, cierre «Comenta…» y subtítulos. Puedes revisar la transcripción antes de montar o corregirla después.

A OpenAI van el audio, el texto, las imágenes adjuntas y, si eliges detectar la cara automáticamente, 3 fotogramas. El vídeo no sale de tu equipo. La posición de la cara es una estimación: si los gráficos la rozan, elige «arriba» o «centro».

## Reglas de maquetación

Se aplican en el código, no dependen de la IA: márgenes para la interfaz de las redes, carril propio para subtítulos y logo, el texto del cliente se muestra entero (se encoge o usa más líneas; en vídeo propio, lo que la IA escriba a medias o sin haberse dicho se quita), ajuste final si algo no cabe y velo suficiente para leer sobre cualquier vídeo. Para comprobarlas en una carpeta de diseños, con textos extremos y fotogramas reales:

```
npm run build
node scripts/auditar-maquetacion.mjs <carpeta de diseños> <carpeta de salida>
```

El informe es una ayuda, no una garantía: hay que mirar los fotogramas.

## Requisitos

- [Git](https://git-scm.com/downloads)
- [Node.js](https://nodejs.org/) **22.12 o superior**
- Conexión a internet para instalar y para llamar a OpenAI y ElevenLabs
- Una clave de OpenAI y, para vídeos con voz, otra de ElevenLabs (no hace falta tener diseños: hay «diseño libre» y un editor)

## Instalación

Un comando por línea (así funciona igual en PowerShell, CMD y bash). Copia la dirección de esta página tal cual.

```
git clone https://github.com/tixora-es/tixora-studio.git tixora-studio
cd tixora-studio
npm run setup
npm start
```

`npm run setup` instala las dependencias, compila y descarga el navegador de render (unos 100 MB). La salida detallada queda en `logs/setup.log`; si algo falla, verás el paso y las últimas líneas.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm start` | Arranca en segundo plano, muestra la URL y te devuelve la consola. Si ya estaba en marcha, no lo duplica |
| `npm run status` | Dice si está en marcha y en qué URL |
| `npm stop` | Lo para (y cualquier render en curso, que se reanuda al volver a arrancar) |
| `npm run setup` | Instalar o actualizar (después de `git pull`; antes, `npm stop`) |
| `npm start -- --new-port` | Elegir otro puerto si el guardado lo ocupa otro programa |
| `npm start -- --foreground` | Arrancar en primer plano, con la salida en la consola |

El registro del servidor es `servidor.log`, en la carpeta de configuración (ver [Seguridad](#seguridad)). La terminal respeta `NO_COLOR` y usa ASCII en consolas sin Unicode.

### Notas por sistema

| Sistema | Qué se ha probado |
|---|---|
| **Windows** | El autor ha confirmado la instalación (`npm run setup`) y la interfaz **de la versión anterior**, con `npm start` en primer plano. El arranque en segundo plano, `npm run status` y `npm stop` se comprueban en GitHub Actions. Si PowerShell bloquea `npm` por la política de ejecución, usa `npm.cmd` o CMD. No se admiten carpetas de diseños en rutas de red |
| **macOS** | Instalación, pruebas, arranque y parada comprobados en GitHub Actions. Sin probar a mano ni con render |
| **Linux** | Instalación, comandos y render probados durante el desarrollo, con OpenAI y ElevenLabs simulados. El navegador de render puede necesitar [bibliotecas del sistema](https://www.remotion.dev/docs/miscellaneous/linux-dependencies) |

**La generación con las API reales de OpenAI y ElevenLabs no está probada en ningún sistema.**

## Primer uso

Abre la URL. La aplicación te guía y no deja generar hasta que esté lo necesario.

![Pantalla de primeros pasos](docs/img/primer-uso.png)

### 1. Pon tus claves

![Ajustes con las claves guardadas](docs/img/ajustes.png)

**OpenAI** (escribe el guion)
1. Entra en [platform.openai.com/api-keys](https://platform.openai.com/api-keys) y crea una clave (empieza por `sk-`).
2. Necesitas saldo o facturación activa. Si restringes la clave, permite las peticiones a los modelos.

**ElevenLabs** (pone la voz; solo hace falta en vídeos con voz)
1. En [elevenlabs.io](https://elevenlabs.io), abre tu perfil, apartado **API Keys**, y crea una (las actuales empiezan por `sk_`).
2. Si limitas los permisos, activa al menos **Voices: Read** y **Text to Speech**.
3. Al crear con voz puedes elegir una voz de tu cuenta o pegar su **ID de voz** (la app comprueba que exista y enseña su nombre). Si es de la Voice Library y no la encuentra, añádela antes a «My Voices». En el plan gratuito las voces de la Voice Library no se pueden usar por API.

Al guardar, la clave se comprueba sin gastar créditos (listando modelos o voces). Esa prueba no garantiza que quede saldo ni permiso para generar audio; si algo falla después, el mensaje dice el motivo.

### 2. Elige la carpeta

Es tu "base de datos": guarda tus diseños y todo lo que crees. Elige una carpeta aparte (puede estar sincronizada; **puede estar vacía**). **No necesitas ningún diseño previo**: con la carpeta vacía puedes crear con el «diseño libre» (más abajo) o hacer tus diseños en la propia app.

Cada diseño es una carpeta con su `diseno.json`. Si ya tienes diseños, descomprímelos dentro:

```
MisDiseños/
  ejemplo-lumbre/
    diseno.json
    fuentes/  marca/  audio/  muestras/
```

**Para probar con diseños:** copia las carpetas de [`examples/disenos/`](examples/disenos) dentro de tu carpeta. Son ficticias: `ejemplo-lumbre` (panadería) y `ejemplo-orbita` (club de astronomía) para vídeos 9:16, `ejemplo-bloques` (escenas voxel), `ejemplo-panorama` (carrusel panorámico) y `ejemplo-curso` (clips 16:9, con vídeo de fondo opcional en `clip/fondo.mp4`).

![Galería de diseños](docs/img/disenos.png)

### 3. Crea

Elige el producto (vídeo, historias o carrusel), describe lo que quieres, elige diseño y opciones, y genera. Un vídeo dura hasta 60 s; las historias son de 1 a 10 piezas; los carruseles, de 2 a 10 (con 2: portada y cierre; un diseño que fije un número exacto de piezas lo mantiene), en PNG, en clips o mezclados. Puedes seguir el progreso, cancelar, reintentar, reproducir y descargar; en las series, una pieza suelta o todo en un ZIP, y rehacer una sola pieza sin repetir las demás.

| Crear | Resultado |
|---|---|
| ![Formulario de creación](docs/img/crear.png) | ![Vídeo terminado](docs/img/video.png) |

Cada proyecto queda en `<carpeta de diseños>/_proyectos/<id>/`. La cola genera un trabajo cada vez. Las historias admiten voz (apagada por defecto); los carruseles no llevan audio.

## Diseños: libre, editor y descripción con palabras

Un diseño son colores, tipografías, logo, música, formato y los tipos de producto para los que sirve. Hay tres formas de tener uno:

- **Diseño libre.** En *Crear*, elige «Diseño libre»: la IA propone colores, tipografía y composición según tu encargo y la app los usa en esa creación. La propuesta son **datos** (nunca código), validados contra el esquema del motor, con una comprobación de legibilidad del texto. Al terminar, el proyecto te deja **guardarlo como diseño** en tu carpeta.
- **Editor.** En *Diseños → Nuevo diseño* (o *Editar* y *Duplicar* en cada diseño) ajustas nombre, formato, tipos de producto, colores, tipografías (las tres incluidas, con su licencia, o las que subas), esquinas, botones, transición, logo y música. Verás una maqueta al instante y, con *Ver con el motor*, una imagen dibujada por el propio motor de vídeo. Borrar pide confirmación y no toca enlaces ni trabajos en curso. Editar un diseño conserva todo lo que el editor no gestiona.
- **Describirlo con palabras.** En el editor, cuenta el estilo y la IA rellena los campos; tú los ajustas antes de guardar. Usa tu clave de OpenAI.

| Editor | Vista previa del motor |
|---|---|
| ![Editor de diseños](docs/img/editor.png) | ![Vista previa real](docs/img/editor-vista-previa.png) |

| Crear con diseño libre | Guardarlo como diseño |
|---|---|
| ![Crear con diseño libre](docs/img/crear-libre.png) | ![Guardar el estilo propuesto](docs/img/diseno-libre.png) |

Lo que sube el usuario (tipografías, logos, música) se comprueba por tipo, tamaño y contenido; los SVG se sanean y las rutas no pueden salir de la carpeta del diseño. Las tipografías que subas son responsabilidad tuya (licencia). Cada guardado se prepara aparte, se valida con el motor y solo entonces se publica, así que nunca queda un diseño a medias.

## Seguridad

> **No hay login.** Está pensada para tu ordenador personal. No la uses en equipos compartidos ni la expongas a la red.

- Solo escucha en `127.0.0.1`, valida `Host` y `Origin`, y la API exige un token que cambia en cada arranque. Otros usuarios o programas del mismo equipo pueden acceder a `127.0.0.1`.
- Las claves se guardan cifradas (AES-256-GCM) en `secrets.json`; la clave de cifrado está en `master.key`, en la misma carpeta. El cifrado evita exposiciones accidentales, no protege frente a quien ya pueda leer tu carpeta de usuario.
- De tus diseños no se ejecuta nada y los SVG se sanean.
- **Qué sale de tu equipo:** el encargo, las imágenes y textos adjuntos y la descripción del diseño van a OpenAI; la narración, a ElevenLabs. Ambos cobran según su tarifa.

| Sistema | Carpeta de configuración |
|---|---|
| Windows | `%APPDATA%\TixoraStudioLocal` |
| macOS | `~/Library/Application Support/TixoraStudioLocal` |
| Linux | `~/.config/tixora-studio-local` (respeta `XDG_CONFIG_HOME`) |

Se puede cambiar con `TIXORA_STUDIO_CONFIG_DIR`. El modelo de OpenAI, con `TIXORA_STUDIO_OPENAI_MODEL`.

## Estado del proyecto

Es una primera versión. Las pruebas usan proveedores simulados: **no se ha verificado ninguna generación con las API reales de OpenAI ni de ElevenLabs**, así que pueden aparecer errores al usar tus claves. Tampoco se ha probado la GPU en el render voxel.

| | Estado |
|---|---|
| Vídeo de hasta 60 s con el formato del diseño | Implementado; render probado en Linux con guion simulado |
| Voz y subtítulos | Implementado; probado solo con voz simulada, sin verificar con ElevenLabs |
| Música del diseño y adjuntos | Implementado; probado con datos de prueba, sin verificar con las API reales |
| Historias y carruseles (series de 1 a 10 con un solo guion, PNG y clips, numeración, rehacer una pieza, ZIP) | Implementado; probado con guion simulado y render real en Linux |
| Diseño libre, editor de diseños, descripción con palabras y vista previa | Implementado; probado con IA simulada y render real en Linux |
| Maquetas animadas, bucle sin corte y ajustes de estilo | Implementado; parte comprobada a ojo en Linux (no la ola letra a letra ni los sonidos). Las maquetas son genéricas, no copias de ningún original |
| Escenas voxel generadas por encargo | Implementado; probado con cinco escenas escritas a mano, **no con un modelo real**. GPU sin probar. Las etiquetas pueden tapar texto y el contraste en estudio oscuro es bajo |
| Carrusel panorámico, clips 16:9, fondo de vídeo, objetos con alfa | Implementado; render real en Linux con guion simulado. Panorama probado con 2 y 5 piezas, no con 10. El fondo de vídeo no se ha renderizado completo; sin vista previa antes de montar; la interfaz de estas piezas no tiene pruebas propias |
| Instalación, arranque y parada en Windows y macOS | Comprobados de forma automática con [GitHub Actions](.github/workflows/ci.yml) en Ubuntu, Windows y macOS (sin render ni claves reales) |

## Licencias

- **Remotion:** el render usa [Remotion](https://www.remotion.dev), que **tiene licencia propia**. Es gratuita para particulares y equipos pequeños y de pago para empresas a partir de cierto tamaño. Comprueba tu caso en [remotion.dev/license](https://www.remotion.dev/license).
- **Fuentes:** Figtree, Questrial y Space Mono, bajo SIL Open Font License 1.1 (textos en [`web/src/assets/fonts/`](web/src/assets/fonts)).
- **Código:** [MIT](LICENSE). El nombre y el logotipo de Tixora son marca de Tixora y no entran en esa licencia ([TRADEMARK.md](TRADEMARK.md)).

## Desarrollo

```
npm run typecheck
npm test
npm run smoke   # con la app instalada: start, status, stop y una petición a la interfaz
```

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) ejecuta `setup`, `typecheck`, `test` y `smoke` en Ubuntu, Windows y macOS. La última ejecución sobre `main` (5 de diciembre de 2026) pasó en los tres.

Prueba con render real: variable `STUDIO_TEST_RENDER=1` al ejecutar `npm test`. Para ver la salida completa de npm, añade `--loglevel=notice`.

Estructura: `server/` (API y servidor web), `web/` (interfaz React), `engine/` ([contrato, composición y render](engine/README.md)), `scripts/` (instalación y control en Node, sin bash).

<details>
<summary>API local y formato de los diseños</summary>

| Ruta (`/api`) | Qué hace |
|---|---|
| `GET /voices` | Voces de tu cuenta de ElevenLabs |
| `GET /voices/:id` | Comprueba un ID de voz pegado a mano: `{ id, nombre, aviso }` |
| `POST /projects` | `{ encargo, diseno, duracionS?, voz?: { id }, musica?, subtitulos?, producto?: video\|historia\|carrusel, piezas?, formato?: imagen\|animacion\|mixto, numeracion? }` |
| `POST /projects/:id/pieces/:n/redo` · `GET …/pieces/:n/file` · `GET …/zip` | Rehacer, descargar una pieza o todo en ZIP |
| `PUT /projects/:id/attachments?name=` | Adjunto binario (png, jpg, webp, mp4, webm, txt, md, csv) |
| `POST /projects/:id/generate` · `/cancel` · `/retry` | Generar, cancelar, reintentar |
| `DELETE /projects/:id` | Borrar un borrador |
| `GET /projects` · `/projects/:id` · `/projects/:id/video` | Estado, progreso y descarga |
| `POST /projects/:id/save-design` | `{ nombre }`: guarda el estilo del «diseño libre» (`diseno: "_libre"`) como diseño |
| `GET /designs/:folder/draft` · `POST /designs` · `PUT /designs/:folder` · `DELETE /designs/:folder` · `POST /designs/:folder/duplicate` | Editor (el cuerpo es un borrador validado) |
| `PUT /designs/:folder/files?kind=fuente\|logo\|musica&name=` | Subida binaria confinada al diseño |
| `POST /designs/suggest` · `POST /designs/preview` | Estilo a partir de una descripción · imagen del motor |

Diseño: `<carpeta>/<id>/diseno.json` (formato `tixora-diseno/1`). El nombre de la carpeta debe coincidir con el `id`. Las rutas son relativas, con `/`, y no pueden salir de la carpeta del diseño (tampoco con enlaces).

</details>
