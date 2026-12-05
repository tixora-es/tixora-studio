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

## Escenas voxel (3D de bloques)

Un diseño es voxel si trae `estructura.voxel.estilo` o si su id o nombre contiene «voxel». Ambientes: `estudio_claro`, `estudio_oscuro`, `maqueta`, `presentador_movil`, `portada`. Los colores y las fuentes salen del diseño.

- La IA inventa cada escena como datos (modelos de cajas, cilindros, esferas y tejados, con grupos, repetición y simetría; objetos de la biblioteca; cámara; animaciones; luces; etiquetas). Nunca ejecuta código.
- Antes de montar se comprueban apoyo, solapes, límites, encuadre y texto legible; los errores vuelven a la IA (hasta 3 intentos).
- En vídeos se enseña un fotograma por escena antes de grabar la voz y montar; cada escena se puede rehacer sola.
- El titular en pantalla se oculta cuando hay subtítulos.
