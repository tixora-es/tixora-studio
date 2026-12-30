/**
 * Subtítulos desde palabras con tiempos (SIN React): agrupación en bloques, palabra activa y exportación `.srt`.
 * La misma agrupación alimenta el render (kit/subtitulos.tsx) y `buildSrt`, para que el `.srt` coincida con lo quemado en el vídeo.
 */
import { normalizarNumeros, type DictadoNumeros } from "./numeros";

export interface PalabraT {
  palabra: string;
  inicio: number;
  fin: number;
}

export interface BloqueSubtitulo {
  palabras: PalabraT[];
  /** Aparición del bloque (s). */
  inicio: number;
  /** Desaparición (s): inicio del siguiente bloque, o fin de la última palabra + cola si hay un silencio largo. */
  fin: number;
  texto: string;
}

export interface OpcionesAgrupacion {
  /** 1–8. Por defecto 4. */
  palabrasPorBloque?: number;
  /** Máximo de caracteres por bloque (incluye espacios). Por defecto 19. */
  maxCaracteres?: number;
  /** Fin de la voz/vídeo (s): cierra el último bloque. */
  totalS?: number;
}

/** Caracteres por bloque según el estilo (palabra activa: líneas cortas; frase/línea clásica: frases largas). */
export const MAX_CARACTERES_ESTILO = {
  palabra_activa_caja: 19,
  palabra_activa_color: 19,
  karaoke: 24,
  palabra_grande: 1,
  frase: 42,
  linea_clasica: 42,
} as const;

/**
 * Tope de caracteres de un bloque. Con 1–4 palabras por bloque manda el tope del estilo (líneas cortas, como siempre); con 5–8 el
 * usuario pide bloques más largos de verdad, así que el tope crece con el número pedido (~6,5 caracteres por palabra) en vez de
 * cortar el bloque a las 3 palabras y dejar la opción sin efecto.
 */
export const maxCaracteresBloque = (estilo: keyof typeof MAX_CARACTERES_ESTILO, palabrasPorBloque = 4): number =>
  estilo === "palabra_grande" ? 1 : Math.max(MAX_CARACTERES_ESTILO[estilo], palabrasPorBloque > 4 ? Math.round(palabrasPorBloque * 6.5) : 0);

/** Cola máxima que un bloque permanece tras su última palabra cuando le sigue un silencio. */
export const COLA_BLOQUE_S = 0.6;

const FIN_FRASE = /[.?!…]["')\]»]*$/;
const COMA = /[,;:]["')\]»]*$/;

const VACIAS = new Set("el la los las un una unos unas de del al a en y e o u ni que con por para sin su sus tu tus mi mis lo le les se me te nos es son si sólo solo muy más como pero".split(" "));

/** Un artículo o una conjunción solos en pantalla no dicen nada: van con la palabra siguiente (o la anterior tras una pausa). */
export function unirVacias<T extends { palabra: string; inicio: number; fin: number }>(bloques: T[][]): T[][] {
  const out = [...bloques];
  const vacio = (b: T[]) => b.every((p) => VACIAS.has(p.palabra.toLowerCase().replace(/[^\p{L}]/gu, "")));
  for (let i = 0; i < out.length; i++) {
    const b = out[i]!;
    if (!vacio(b)) continue;
    const sig = out[i + 1];
    if (sig && sig[0]!.inicio - b[b.length - 1]!.fin <= 0.8) out.splice(i, 2, [...b, ...sig]), i--;
    else if (i > 0) out.splice(i - 1, 2, [...out[i - 1]!, ...b]), i--;
  }
  return out;
}

/**
 * Agrupa palabras en bloques respetando la puntuación: cierra el bloque tras fin de frase,
 * tras coma si ya hay ≥ 2 palabras, al llegar a `palabrasPorBloque` o al superar `maxCaracteres`.
 */
export const agruparPalabras = (palabras: PalabraT[], o: OpcionesAgrupacion = {}): BloqueSubtitulo[] => {
  const limite = Math.max(1, Math.min(8, Math.round(o.palabrasPorBloque ?? 4)));
  const maxChars = o.maxCaracteres ?? 19;
  const limpias = palabras.filter((p) => p.palabra.trim().length > 0).map((p) => ({ ...p, palabra: p.palabra.trim() }));
  const grupos: PalabraT[][] = [];
  let cur: PalabraT[] = [];
  limpias.forEach((w, i) => {
    // Si añadir la palabra desborda los caracteres, el bloque en curso se cierra ANTES (salvo que esté vacío).
    if (cur.length > 0 && [...cur, w].map((x) => x.palabra).join(" ").length > maxChars) {
      grupos.push(cur);
      cur = [];
    }
    cur.push(w);
    const chars = cur.map((x) => x.palabra).join(" ").length;
    const siguiente = limpias[i + 1];
    const cierra = FIN_FRASE.test(w.palabra) || (COMA.test(w.palabra) && cur.length >= 2) || cur.length >= limite || chars >= maxChars || !siguiente;
    if (cierra) {
      grupos.push(cur);
      cur = [];
    }
  });
  if (cur.length) grupos.push(cur);
  // Modo de una palabra: nunca un artículo o conjunción sueltos.
  const finales = maxChars <= 1 ? unirVacias(grupos) : grupos;
  return finales.map((ws, i) => {
    const ultimaFin = ws[ws.length - 1].fin;
    const sig = finales[i + 1]?.[0].inicio;
    const cola = ultimaFin + COLA_BLOQUE_S;
    let fin = sig !== undefined ? Math.min(sig, cola) : o.totalS !== undefined ? Math.max(ultimaFin, Math.min(o.totalS, cola)) : cola;
    if (fin <= ws[0].inicio) fin = ws[0].inicio + 0.2;
    return { palabras: ws, inicio: ws[0].inicio, fin, texto: ws.map((x) => x.palabra).join(" ") };
  });
};

/** Bloque visible en `t` (con 30 ms de antelación). */
export const bloqueEn = (bloques: BloqueSubtitulo[], t: number): BloqueSubtitulo | undefined => bloques.find((b) => t >= b.inicio - 0.03 && t < b.fin);

/** Índice de la palabra activa del bloque en `t` (-1 antes de la primera). La activa dura hasta que empieza la siguiente (o el fin del bloque). */
export const palabraActiva = (b: BloqueSubtitulo, t: number): number => {
  let idx = -1;
  b.palabras.forEach((w, i) => {
    if (t >= w.inicio - 0.02) idx = i;
  });
  return idx;
};

/** Progreso 0–1 de una palabra (para el relleno tipo karaoke). */
export const progresoPalabra = (b: BloqueSubtitulo, i: number, t: number): number => {
  const w = b.palabras[i];
  const fin = Math.max(w.fin, w.inicio + 0.12);
  return Math.max(0, Math.min(1, (t - w.inicio) / (fin - w.inicio)));
};

export interface OpcionesSrt extends OpcionesAgrupacion {
  estilo?: keyof typeof MAX_CARACTERES_ESTILO;
  mayusculas?: boolean;
  /** Dictado de números del texto mostrado (por defecto `normal`). */
  dictadoNumeros?: DictadoNumeros;
  /** Idioma de la voz para el dictado de números (por defecto `es`). */
  idioma?: string;
  /** Caracteres por línea dentro de un subtítulo (ajuste a 2 líneas). Por defecto 42. */
  maxLinea?: number;
  /** Desplazamiento temporal (s), p. ej. si el vídeo empieza antes que la voz. */
  desfaseS?: number;
}

const pad = (n: number, l = 2) => String(n).padStart(l, "0");
export const formatoTiempoSrt = (s: number): string => {
  const ms = Math.max(0, Math.round(s * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const sec = Math.floor((ms % 60_000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(sec)},${pad(ms % 1000, 3)}`;
};

/** Reparte el texto en ≤ 2 líneas equilibradas de a lo sumo `maxLinea` caracteres. */
const dosLineas = (texto: string, maxLinea: number): string => {
  if (texto.length <= maxLinea) return texto;
  const ws = texto.split(" ");
  let mejor = 1;
  let mejorDif = Infinity;
  for (let i = 1; i < ws.length; i++) {
    const a = ws.slice(0, i).join(" ").length;
    const b = ws.slice(i).join(" ").length;
    const dif = Math.abs(a - b) + (a > maxLinea || b > maxLinea ? 1000 : 0);
    if (dif < mejorDif) { mejorDif = dif; mejor = i; }
  }
  return `${ws.slice(0, mejor).join(" ")}\n${ws.slice(mejor).join(" ")}`;
};

/**
 * Texto `.srt` desde las palabras de la voz. Agrupa como en pantalla (`estilo`, `palabrasPorBloque`); `palabra_grande` (1 palabra por bloque)
 * se exporta como `frase` para que el archivo sea legible. Sin palabras → cadena vacía. Cada subtítulo acaba antes de que empiece el siguiente.
 */
export const buildSrt = (palabras: PalabraT[], o: OpcionesSrt = {}): string => {
  const estilo = o.estilo && o.estilo !== "palabra_grande" ? o.estilo : o.estilo === "palabra_grande" ? "frase" : undefined;
  const maxCaracteres = o.maxCaracteres ?? (estilo ? maxCaracteresBloque(estilo, o.palabrasPorBloque ?? 8) : maxCaracteresBloque("frase", o.palabrasPorBloque ?? 8));
  const bloques = agruparPalabras(normalizarNumeros(palabras, o.dictadoNumeros ?? "normal", o.idioma ?? "es"), { palabrasPorBloque: o.palabrasPorBloque ?? 8, maxCaracteres, totalS: o.totalS });
  const d = o.desfaseS ?? 0;
  const maxLinea = o.maxLinea ?? 42;
  return bloques
    .map((b, i) => {
      const ini = Math.max(0, b.inicio + d);
      let fin = b.fin + d;
      const sig = bloques[i + 1];
      if (sig && fin > sig.inicio + d) fin = sig.inicio + d;
      if (fin < ini + 0.3) fin = ini + 0.3;
      const texto = dosLineas(o.mayusculas ? b.texto.toUpperCase() : b.texto, maxLinea);
      return `${i + 1}\n${formatoTiempoSrt(ini)} --> ${formatoTiempoSrt(fin)}\n${texto}\n`;
    })
    .join("\n");
};

/** Primera frase de la voz (para el inicio tipo «gancho» sin texto explícito). */
export const primeraFrase = (palabras: PalabraT[], maxPalabras = 14): string => {
  const out: string[] = [];
  for (const p of palabras) {
    out.push(p.palabra.trim());
    if (FIN_FRASE.test(p.palabra.trim()) || out.length >= maxPalabras) break;
  }
  return out.join(" ");
};

/** Altura del hueco reservado para las líneas de subtítulos (en tamaños de fuente). */
const LINEAS_BANDA = 2.6;

export interface LienzoSubtitulos {
  w: number;
  h: number;
  u: number;
  area: { x: number; y: number; w: number; h: number };
}

/** Hueco que ocupan los subtítulos en el lienzo (SIN React): lo usan quien los pinta y quien debe esquivarlos. */
export const bandaSubtitulos = (
  st: { estilo: string; posicion: string; escala: number; barraProgreso: boolean; yPx?: number; tamanoPx?: number },
  c: LienzoSubtitulos,
  escalaTexto: number,
) => {
  const factor = st.estilo === "palabra_grande" ? 1.9 : st.estilo === "frase" ? 0.92 : st.estilo === "linea_clasica" ? 0.82 : 1;
  const base = (st.tamanoPx ?? 76) * c.u * st.escala * escalaTexto * factor;
  const margenInf = Math.max(80 * c.u, Math.min(0.1 * c.h, 220 * c.u));
  const ancho = st.posicion === "zona_segura" ? c.area.w : c.w - 2 * Math.max(60 * c.u, c.w * 0.06);
  const x = st.posicion === "zona_segura" ? c.area.x : (c.w - ancho) / 2;
  const H = base * LINEAS_BANDA + (st.barraProgreso ? base * 0.4 : 0);
  const top =
    st.yPx !== undefined ? Math.min(st.yPx * c.u, c.h - H)
    : st.posicion === "centro" ? (c.h - H) / 2
    : st.posicion === "superior" ? margenInf
    : st.posicion === "zona_segura" ? c.area.y + c.area.h - H
    : c.h - margenInf - H;
  return { base, x, top, ancho, H, abajo: st.posicion === "inferior" || st.posicion === "zona_segura" };
};

/** Hueco bajo el contenido para el rótulo «Datos de ejemplo», en tamaños de su fuente. */
export const HUECO_ROTULO = 2;

/**
 * Área de una escena: termina antes de los subtítulos (si van abajo) y deja sitio debajo para el rótulo (si lo hay).
 * El rótulo se pinta justo bajo el área devuelta, así no pisa ni el contenido ni los subtítulos.
 */
export const areaContenido = <T extends { y: number; h: number }>(area: T, topSubtitulos: number | null, fuenteRotulo: number): T => {
  const limite = Math.min(area.y + area.h, topSubtitulos ?? Infinity);
  return { ...area, h: limite - fuenteRotulo * HUECO_ROTULO - area.y };
};
