# Ajustes de estilo de un `diseno.json`

Todas las claves son opcionales: un diseño sin ellas sigue funcionando.

| Clave | Qué hace |
|---|---|
| `tema.tipografia.<rol>` | `peso`, `tracking` (em), `interlineado`; en `titulos`, también `tamanoPx`. Roles: `titulos`, `subtitulos`, `texto`, `etiqueta` |
| `tema.curva` | `editorial`, `power2`, `power3`, `expo`, `lineal` o `[x1, y1, x2, y2]` |
| `tema.degradado` | `angulo` y `paradas` `[{color, en}]` de las cajas con degradado |
| `tema.ambiente` | `auto`, `ninguno`, `luces`, `cielo`, `noche` |
| `tema.formas.sombraColor` | Color de la sombra dura de las tarjetas |
| `tema.efectosTexto` | Añade `cursiva_clave` (la fuente necesita su cursiva en `tema.fuentes`) |
| `tema.otrosEfectos` | Añade `banda_lectura` |
| `tema.animacionTexto` | `ola`: salto letra a letra |
| `logo.posicion` | También `arriba_centro` y `abajo_centro` |
| `logo.monocromoEnOscuro` | Logo en blanco sobre fondos oscuros |
| `audio.efectos[].tipo` | `whoosh`, `clic`, `pop`, `ding`, `error`, `tick` |
| `audio.musica.niveles` | `hablando` y `huecos`: volumen exacto con voz |
| `subtitulos` | `yPx`, `tamanoPx`, `pesoClave`, `escalaGancho` |

## Lo que se deduce solo

- Titulares: si el diseño trae la fuente de títulos sin peso 300, se usa el más grueso.
- Gráficos `degradado` con esquinas `pildora` o `redondeado`: composición centrada y fondo de luces.
- Efectos `degradado` y `caja_resalte` juntos: el degradado va en la caja de la palabra clave.
- `letra_a_letra` y `rebote` juntos: ola en el titular.
- `producto.porTipo.historia.bucle`: los clips sin voz se montan como bucle sin corte.
- `franjaLibreY`: ahí van las pistas, botones y pegatinas.
- Mecanismos de continuidad `desliza` (si menciona «pestaña») y `etiqueta…`: pestaña lateral y rótulo.
- Sonidos de las maquetas: ficheros `pop`, `tick`, `ding` y `error` de `audio/`, por tipo o nombre.

## Vídeo propio (`videoPropio`)

Un diseño con este bloque pinta sobre el vídeo del usuario: `titular` (editorial, impacto, limpio, revista), `tarjeta` (ventana, borde, suave), `subtitulos` (palabra, pildora, lineas), `fondoPantalla` (liso, manchas, rejilla), `tinta`, `resalte`, `velo` y `zoom`. Los colores de los paneles salen de `tema.colores` (`fondo`, `secundario`, `acento`, `texto`). La geometría que protege la cara está en `engine/src/spec/propio.ts`.

## Escenas voxel (3D de bloques)

Un diseño es voxel si trae `estructura.voxel.estilo` o si su id o nombre contiene «voxel». Ambientes: `estudio_claro`, `estudio_oscuro`, `maqueta`, `presentador_movil`, `portada`. Los colores y las fuentes salen del diseño.

- La IA inventa cada escena como datos (modelos de cajas, cilindros, esferas y tejados, con grupos, repetición y simetría; objetos de la biblioteca; cámara; animaciones; luces; etiquetas). Nunca ejecuta código.
- Antes de montar se comprueban apoyo, solapes, límites, encuadre y texto legible; los errores vuelven a la IA (hasta 3 intentos).
- En vídeos se enseña un fotograma por escena antes de grabar la voz y montar; cada escena se puede rehacer sola.
- El titular en pantalla se oculta cuando hay subtítulos.

## Piezas especiales

- **Panorama**: un carrusel cuyo `producto.porTipo.carrusel.continuidad.mecanismos` incluye el id `panorama-partido`. Todas las diapositivas son ventanas de un mismo lienzo ilustrado (dibujos genéricos del motor, hilo continuo, objetos partidos en las costuras). Al rehacer una diapositiva se conservan su cielo y el objeto que comparte con la siguiente. No usa cámara, viñeta, grano ni logo.
- **Clips 16:9**: un diseño horizontal cuyo vídeo no admite voz genera clips sueltos desde 3 s (cortinilla, cartel de pausa, diagramas).
- **Vídeo de fondo opcional**: `recursos.clipFondo.srcOpcional` (o `src`), ruta relativa a la carpeta del diseño (`.mp4` o `.webm`, máx. 300 MB), con `duracionS` para que se repita. Lo aportas tú; se usa sin sonido y con un velo del color de fondo. Si el fichero no está, el fondo es liso.
- **Fondo transparente**: se marca al crear un vídeo. Salida MOV (ProRes 4444) y WebM (VP9), ambos con alfa y sin audio.
- **Formato 1200×1200**: admitido además de los anteriores.
