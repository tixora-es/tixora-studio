/** Reglas de maquetación: deterministas, se aplican al montar y al pintar, y las comprueba el auditor. */

/** Tamaños mínimos legibles en un lienzo de 1080 px de lado corto. */
export const TEXTO_MIN = 28;
export const TEXTO_MIN_SECUNDARIO = 22;
/** Contraste mínimo de texto grande (≥40 px) y pequeño (WCAG 2.1 AA). */
export const CONTRASTE_GRANDE = 3;
export const CONTRASTE_TEXTO = 4.5;

export interface Margenes { top: number; bottom: number; left: number; right: number }
/**
 * Franjas que tapa la interfaz de la red social (lienzo de 1080 de lado corto). En 9:16: barra superior, pie con
 * el texto de la publicación y los botones. Las diapositivas de carrusel no tienen interfaz encima.
 */
export const margenesInterfaz = (ancho: number, alto: number): Margenes => {
  const u = Math.min(ancho, alto) / 1080;
  return alto / ancho > 1.6 ? { top: 90 * u, bottom: 200 * u, left: 48 * u, right: 48 * u } : { top: 36 * u, bottom: 36 * u, left: 36 * u, right: 36 * u };
};

export const contarPalabras = (t: string) => t.split(/\s+/).filter(Boolean).length;

/** Segundos en pantalla para que dé tiempo a leer `texto`. */
export const tiempoLecturaS = (texto: string) => Math.min(6, Math.max(1.5, 0.8 + contarPalabras(texto) / 3.5));

/** Recorta sin partir palabras. Una sola palabra más larga que el hueco se deja entera (la maquetación la encoge). */
export function recortarPalabras(texto: string, max: number): string {
  const t = texto.replace(/\s+/g, " ").trim();
  if ([...t].length <= max) return t;
  let out = "";
  for (const p of t.split(" ")) {
    const next = out ? `${out} ${p}` : p;
    if ([...next].length > max - 1) break;
    out = next;
  }
  // No se deja colgando una preposición, un artículo ni dos puntos.
  out = cerrarTexto(out).replace(/\.+$/, "");
  return out ? `${out}…` : t.split(" ")[0];
}

const COLGANTE = /(^|\s)(a|al|con|de|del|el|en|la|las|lo|los|o|u|y|e|ni|para|por|que|sin|su|sus|tu|tus|un|una|mi|mis|como)$/;

/** Quita lo que deja una frase a medias: «Paso 1:», «Elige el», «Voz y». */
export function cerrarTexto(texto: string): string {
  let t = texto.trim();
  let previo: string;
  do {
    previo = t;
    t = t.replace(/[\s,;:\-–—(«]+$/, "").replace(COLGANTE, "");
  } while (t !== previo);
  return t;
}

/** Luminancia relativa de un color sRGB 0–255. */
export const luminancia = (r: number, g: number, b: number) => {
  const c = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4));
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
};
export const contraste = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * Opacidad mínima de un velo oscuro para que la tinta clara tenga `objetivo`:1 aunque detrás haya blanco puro.
 * Así el texto sobre el vídeo se lee con cualquier fondo, sin tener que medirlo.
 */
export function veloMinimo(tinta: [number, number, number], velo: [number, number, number], objetivo = CONTRASTE_TEXTO): number {
  const lt = luminancia(...tinta);
  for (let a = 0.3; a < 1; a += 0.02) {
    const mezcla = velo.map((v) => v * a + 255 * (1 - a)) as [number, number, number];
    if (lt > luminancia(...mezcla) && contraste(lt, luminancia(...mezcla)) >= objetivo) return Math.round(a * 100) / 100;
  }
  return 1;
}

// ------------------------------------------------------------------ presupuesto de contenido
/**
 * Tamaños de contenido de referencia para el auditor de maquetación («texto largo pero razonable»). No se usan para
 * recortar al pintar: el texto del cliente se muestra entero.
 */
type Presupuesto = Record<string, number>;
const CABECERA: Presupuesto = { titulo: 48, subtitulo: 56, etiqueta: 22 };
export const PRESUPUESTOS: Record<string, Presupuesto> = {
  titular: { texto: 90, subtitulo: 90, etiqueta: 24 },
  cifra_gigante: { etiqueta: 32, texto: 70, prefijo: 3, sufijo: 5 },
  anillo_progreso: { etiqueta: 24, texto: 70 },
  barras_antes_despues: { titulo: 48, etiqueta: 24, "antes.etiqueta": 10, "antes.texto": 8, "despues.etiqueta": 10, "despues.texto": 8, unidad: 3 },
  imagen_pantalla_completa: { titulo: 60, subtitulo: 80 },
  captura_movil: { titulo: 48, texto: 80, etiqueta: 24, puntos: 3, "puntos.": 34 },
  captura_navegador: { titulo: 48, texto: 80, etiqueta: 24, url: 34 },
  lista_numerada: { titulo: 48, items: 4, "items.texto": 48, "items.detalle": 52 },
  cita_testimonio: { cita: 160, autor: 28, cargo: 26, empresa: 26 },
  kpi_delta: { etiqueta: 32, deltaTexto: 22, prefijo: 3, sufijo: 5 },
  tabla_animada: { titulo: 48, columnas: 3, "columnas.": 11, filas: 5, "filas.": 3, "filas..": 11 },
  cierre_cta: { kicker: 44, titular: 50, boton: 24, pasos: 3, "pasos.": 34, contacto: 34 },
  mensajes: { ...CABECERA, items: 4, "items.autor": 18, "items.texto": 40, nombre: 18, estado: 10 },
  chat: { ...CABECERA, mensajes: 4, "mensajes.texto": 56, confirmacion: 30, nombre: 22, estado: 22 },
  calendario: { ...CABECERA, dias: 7, horas: 6, citas: 8, "citas.nombre": 10, "citas.detalle": 10, aviso: 40 },
  buscador: { ...CABECERA, consulta: 28, resultados: 3, "resultados.titulo": 28, "resultados.detalle": 36, nombre: 20 },
  llamada: { ...CABECERA, frases: 3, "frases.": 46, nombre: 20, estado: 22 },
  checklist: { ...CABECERA, items: 5, "items.": 28, progreso: 20 },
  hoja_calculo: { ...CABECERA, columnas: 3, "columnas.": 10, filas: 5, "filas.": 3, "filas..": 10, aviso: 32 },
  factura_contabilidad: { ...CABECERA, campos: 4, "campos.nombre": 16, "campos.valor": 16, documento: 18, destino: 20, estado: 18 },
  web_montandose: { ...CABECERA, url: 30, titular: 28, boton: 16, pasos: 3, "pasos.": 11, estado: 8 },
  reloj_arena: { ...CABECERA },
  antes_despues: { ...CABECERA, antes: 4, "antes.": 28, despues: 4, "despues.": 28, resultado: 32 },
  cortinilla: { titulo: 56, subtitulo: 64, etiqueta: 20 },
  cartel_pausa: { titulo: 56, pasos: 3, "pasos.": 40 },
  diagrama: { titulo: 44, etiqueta: 22, nodos: 4, "nodos.detalle": 34 },
};
