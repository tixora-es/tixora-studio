/**
 * Dictado de números de los subtítulos (SIN React). Normaliza el TEXTO A MOSTRAR de las palabras con tiempos; la voz no cambia.
 *
 *  - `normal`: los enteros sueltos de 0 a 999 escritos con cifras se muestran con letra («20» → «veinte», «35» → «treinta y cinco»).
 *    No se tocan cifras con símbolo («20 %», «5€»), decimales («3,5») ni números de 1000 o más (años, importes…).
 *  - `cifras`: los números dichos con palabras se muestran con cifras («veinte» → «20», «dos mil veinte» → «2000»,
 *    «treinta y cinco por ciento» → «35 %»). Las palabras que forman el número se funden en una sola con el inicio de la primera y el fin
 *    de la última, de modo que el resalte de palabra activa y el `.srt` siguen sincronizados.
 *
 * Español (por defecto) e inglés (`idioma: "en"`: «twenty-five» ↔ «25»); otros idiomas se dejan igual. En español «un/uno/una» sueltos no se convierten («un cliente» no es «1 cliente»), pero sí
 * dentro de un número («treinta y un», «un millón»); en inglés «one» suelto tampoco se convierte.
 */
import type { PalabraT } from "./subtitulos";

export const DICTADOS_NUMEROS = ["normal", "cifras"] as const;
export type DictadoNumeros = (typeof DICTADOS_NUMEROS)[number];
/** Idiomas con dictado de números (es, en). En cualquier otro el texto se muestra tal cual. */
export const IDIOMAS_NUMEROS = ["es", "en"] as const;

// ------------------------------------------------------------------ léxico
const UNIDADES = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciseis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidos", "veintitres", "veinticuatro", "veinticinco", "veintiseis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

/** Con acentos, para mostrar. */
const CON_ACENTO: Record<string, string> = { dieciseis: "dieciséis", veintidos: "veintidós", veintitres: "veintitrés", veintiseis: "veintiséis" };

const VALOR: Map<string, number> = new Map();
UNIDADES.forEach((w, i) => VALOR.set(w, i));
VALOR.set("un", 1).set("una", 1).set("veintiun", 21).set("veintiuna", 21);
DECENAS.forEach((w, i) => w && VALOR.set(w, i * 10));
CENTENAS.forEach((w, i) => {
  if (!w) return;
  VALOR.set(w, i * 100);
  if (i >= 2) VALOR.set(w.replace(/os$/, "as"), i * 100); // doscientas…
});
VALOR.set("cien", 100);

/** Sin mayúsculas ni tildes: «Dieciséis» → «dieciseis». */
const llano = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

// ------------------------------------------------------------------ cifras → letra (0–999)
const aLetras = (n: number, apocope: boolean): string[] => {
  const uno = (w: string) => (apocope ? (w === "uno" ? "un" : w === "veintiuno" ? "veintiún" : w) : w);
  const acento = (w: string) => CON_ACENTO[w] ?? w;
  if (n === 100) return ["cien"];
  const out: string[] = [];
  const c = Math.floor(n / 100);
  const r = n % 100;
  if (c) out.push(CENTENAS[c]);
  if (r === 0 && c) return out;
  if (r < 30) {
    if (r > 0 || !c) out.push(uno(acento(UNIDADES[r])));
  } else {
    const d = Math.floor(r / 10);
    const u = r % 10;
    out.push(DECENAS[d]);
    if (u) out.push("y", uno(acento(UNIDADES[u])));
  }
  return out;
};

// ------------------------------------------------------------------ separación de signos
interface Tok { pal: PalabraT; pre: string; nucleo: string; post: string; llano: string }
const PARTE = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su;
const tokenizar = (p: PalabraT): Tok => {
  const m = PARTE.exec(p.palabra) ?? [p.palabra, "", p.palabra, ""];
  return { pal: p, pre: m[1], nucleo: m[2], post: m[3], llano: llano(m[2]) };
};
/** Signos que cierran frase/cláusula: un número no puede cruzarlos. */
const CORTA = /[.?!…,;:]/;

// ------------------------------------------------------------------ letra → cifras
interface Parcial { v: number; next: number; solaUnidad1: boolean }

/** Número de 0 a 999 desde `i` (hasta `fin` exclusivo). */
const menorQueMil = (t: Tok[], i: number, fin: number): Parcial | null => {
  if (i >= fin) return null;
  const w0 = t[i].llano;
  if (w0 === "cien") return { v: 100, next: i + 1, solaUnidad1: false };
  let v = 0;
  let j = i;
  const c = VALOR.get(w0);
  const centena = c !== undefined && c >= 100;
  if (centena) {
    v = c;
    j++;
  }
  const x = j < fin ? VALOR.get(t[j].llano) : undefined;
  if (x !== undefined && x < 100) {
    if (x === 0) {
      if (v > 0) return { v, next: j, solaUnidad1: false }; // «ciento cero»: el cero ya no es de este número
      return { v: 0, next: j + 1, solaUnidad1: false };
    }
    v += x;
    j++;
    if (x >= 30 && j + 1 < fin && t[j].llano === "y") {
      const u = VALOR.get(t[j + 1].llano);
      if (u !== undefined && u >= 1 && u <= 9) { v += u; j += 2; }
    }
  } else if (!centena || w0 === "ciento") return null; // «ciento» suelto («por ciento») no es un número
  return { v, next: j, solaUnidad1: j === i + 1 && v === 1 };
};

const esMillon = (w?: string) => w === "millon" || w === "millones";

/** Número completo (hasta 999 999 999) desde `i`. */
const numero = (t: Tok[], i: number, fin: number): { v: number; next: number } | null => {
  let pos = i;
  let total = 0;
  let ok = false;
  let soloUno = false;
  const m = menorQueMil(t, pos, fin);
  if (m && m.next < fin && esMillon(t[m.next].llano)) {
    total += m.v * 1_000_000;
    pos = m.next + 1;
    ok = true;
  }
  if (pos < fin && t[pos].llano === "mil") {
    total += 1000;
    pos++;
    ok = true;
  } else {
    const k = menorQueMil(t, pos, fin);
    if (k && k.next < fin && t[k.next].llano === "mil" && k.v > 1) {
      total += k.v * 1000;
      pos = k.next + 1;
      ok = true;
    }
  }
  const r = menorQueMil(t, pos, fin);
  if (r && !(ok && r.v === 0)) {
    total += r.v;
    soloUno = !ok && r.solaUnidad1;
    pos = r.next;
    ok = true;
  }
  if (!ok || soloUno) return null;
  return { v: total, next: pos };
};


// ------------------------------------------------------------------ inglés
const EN_UNIDADES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_DECENAS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const EN_VALOR = new Map<string, number>();
EN_UNIDADES.forEach((w, i) => EN_VALOR.set(w, i));
EN_DECENAS.forEach((w, i) => w && EN_VALOR.set(w, i * 10));

const enALetras = (n: number): string[] => {
  const out: string[] = [];
  const c = Math.floor(n / 100);
  const r = n % 100;
  if (c) out.push(EN_UNIDADES[c], "hundred");
  if (r === 0 && c) return out;
  if (r < 20) out.push(EN_UNIDADES[r]);
  else out.push(r % 10 ? `${EN_DECENAS[Math.floor(r / 10)]}-${EN_UNIDADES[r % 10]}` : EN_DECENAS[Math.floor(r / 10)]);
  return out;
};

/** «thirty-five» → «thirty» «five» (solo si todas las partes son palabras de número; el resto de guiones se respeta). */
const enExpandir = (palabras: PalabraT[]): PalabraT[] =>
  palabras.flatMap((p) => {
    const m = PARTE.exec(p.palabra);
    const partes = m && m[2].includes("-") ? m[2].split("-") : null;
    if (!partes || !partes.every((x) => EN_VALOR.has(x.toLowerCase()))) return [p];
    const paso = (p.fin - p.inicio) / partes.length;
    return partes.map((x, k) => ({ palabra: `${k === 0 ? m![1] : ""}${x}${k === partes.length - 1 ? m![3] : ""}`, inicio: p.inicio + paso * k, fin: p.inicio + paso * (k + 1) }));
  });

const enMenor = (t: Tok[], i: number, fin: number): Parcial | null => {
  let v = 0;
  let j = i;
  const u = j < fin ? EN_VALOR.get(t[j].llano) : undefined;
  if (u !== undefined && u >= 1 && u <= 9 && j + 1 < fin && t[j + 1].llano === "hundred") {
    v = u * 100;
    j += 2;
    if (j + 1 < fin && t[j].llano === "and" && EN_VALOR.has(t[j + 1].llano) && EN_VALOR.get(t[j + 1].llano)! > 0) j++;
  }
  const x = j < fin ? EN_VALOR.get(t[j].llano) : undefined;
  if (x !== undefined && !(x === 0 && v > 0)) {
    v += x;
    j++;
    if (x >= 20 && j < fin) {
      const d = EN_VALOR.get(t[j].llano);
      if (d !== undefined && d >= 1 && d <= 9) { v += d; j++; }
    }
  } else if (v === 0) return null;
  return { v, next: j, solaUnidad1: j === i + 1 && v === 1 };
};

const enNumero = (t: Tok[], i: number, fin: number): { v: number; next: number } | null => {
  let pos = i;
  let total = 0;
  let ok = false;
  const m = enMenor(t, pos, fin);
  if (m && m.next < fin && t[m.next].llano === "million") { total += m.v * 1_000_000; pos = m.next + 1; ok = true; }
  const k = enMenor(t, pos, fin);
  if (k && k.next < fin && t[k.next].llano === "thousand") { total += k.v * 1000; pos = k.next + 1; ok = true; }
  if (ok && pos + 1 < fin && t[pos].llano === "and" && EN_VALOR.has(t[pos + 1].llano) && !CORTA.test(t[pos - 1].post)) pos++; // «two thousand and five»
  const r = enMenor(t, pos, fin);
  let soloUno = false;
  if (r && !(ok && r.v === 0)) { total += r.v; soloUno = !ok && r.solaUnidad1; pos = r.next; ok = true; }
  else if (ok && t[pos - 1].llano === "and") pos--;
  if (!ok || soloUno) return null;
  return { v: total, next: pos };
};

const NBSP = "\u00a0";
const agrupar = (n: number, idioma: "es" | "en") => (n >= 10_000 ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, idioma === "en" ? "," : NBSP) : String(n));

const aCifras = (palabras: PalabraT[], idioma: "es" | "en"): PalabraT[] => {
  const t = (idioma === "en" ? enExpandir(palabras) : palabras).map(tokenizar);
  const out: PalabraT[] = [];
  let i = 0;
  while (i < t.length) {
    // límite: el número no cruza signos de puntuación (el de cierre del último token sí cuenta como suyo)
    let fin = i + 1;
    while (fin < t.length && !CORTA.test(t[fin - 1].post) && t[fin].pre === "") fin++;
    const n = idioma === "en" ? enNumero(t, i, fin) : numero(t, i, fin);
    if (!n) { out.push(t[i].pal); i++; continue; }
    let next = n.next;
    let sufijo = "";
    // «veinte por ciento» → «20 %»
    if (idioma === "es" && next + 1 < fin && t[next].llano === "por" && t[next + 1].llano === "ciento" && !CORTA.test(t[next].post)) { sufijo = NBSP + "%"; next += 2; }
    else if (idioma === "en" && next < fin && t[next].llano === "percent" && !CORTA.test(t[next - 1].post)) { sufijo = "%"; next += 1; }
    const primero = t[i];
    const ultimo = t[next - 1];
    out.push({ palabra: `${primero.pre}${agrupar(n.v, idioma)}${sufijo}${ultimo.post}`, inicio: primero.pal.inicio, fin: ultimo.pal.fin });
    i = next;
  }
  return out;
};

// ------------------------------------------------------------------ cifras → letra
const aLetra = (palabras: PalabraT[], idioma: "es" | "en"): PalabraT[] => {
  const t = palabras.map(tokenizar);
  const out: PalabraT[] = [];
  t.forEach((tk, i) => {
    const siguiente = t[i + 1];
    const simboloAdelante = siguiente && /^[%€$£°ºª]/.test(siguiente.pal.palabra.trim());
    const entero = /^(0|[1-9]\d{0,2})$/.test(tk.nucleo);
    if (!entero || /[%€$£°ºª/]/.test(tk.post) || /[€$£#@+\-–—/]/.test(tk.pre) || simboloAdelante) { out.push(tk.pal); return; }
    const apocope = !!siguiente && !CORTA.test(tk.post) && !/[)\]»”"']/.test(tk.post);
    const ws = idioma === "en" ? enALetras(Number(tk.nucleo)) : aLetras(Number(tk.nucleo), apocope);
    const { inicio, fin } = tk.pal;
    const paso = (fin - inicio) / ws.length;
    ws.forEach((w, k) => out.push({ palabra: `${k === 0 ? tk.pre : ""}${w}${k === ws.length - 1 ? tk.post : ""}`, inicio: inicio + paso * k, fin: inicio + paso * (k + 1) }));
  });
  return out;
};

/**
 * Texto a mostrar de las palabras según el dictado de números. Devuelve palabras nuevas (nunca modifica las de entrada); conserva la
 * puntuación pegada a cada palabra y los tiempos (las palabras fundidas ocupan el intervalo de todas; las desdobladas lo reparten).
 */
export const normalizarNumeros = (palabras: PalabraT[], modo: DictadoNumeros = "normal", idioma = "es"): PalabraT[] => {
  const limpias = palabras.filter((p) => p.palabra.trim().length > 0).map((p) => ({ ...p, palabra: p.palabra.trim() }));
  const l = String(idioma).toLowerCase().slice(0, 2);
  if (l !== "es" && l !== "en") return limpias;
  return modo === "cifras" ? aCifras(limpias, l) : aLetra(limpias, l);
};

/** Texto de un número entero 0–999 con letra (exportado para tests y mensajes). */
export const numeroALetras = (n: number, idioma: "es" | "en" = "es"): string => {
  const v = Math.max(0, Math.min(999, Math.round(n)));
  return (idioma === "en" ? enALetras(v) : aLetras(v, false)).join(" ");
};
