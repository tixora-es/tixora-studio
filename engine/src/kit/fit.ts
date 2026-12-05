/**
 * Tamaño de fuente que hace que `text` quepa en una caja boxW × boxH.
 * Estimación por anchura media de carácter (em) y número de líneas con ajuste por palabras.
 * Sustituye a `titleSize` (que dependía de 1920×1080 fijo).
 */
export const fitText = (text: string, boxW: number, boxH: number, o: { max: number; min?: number; lineHeight?: number; charW?: number } = { max: 120 }) => {
  const { max, min = 12, lineHeight = 0.95, charW = 0.5 } = o;
  const words = text.split(/\s+/).filter(Boolean);
  const lines = (size: number) => {
    const per = Math.max(1, boxW / (size * charW));
    let n = 1, cur = 0;
    for (const w of words) {
      const len = w.length + (cur ? 1 : 0);
      if (cur + len > per && cur > 0) { n++; cur = w.length; } else cur += len;
      if (w.length > per) n += Math.floor(w.length / per);
    }
    return n + (text.match(/\n/g)?.length ?? 0);
  };
  let size = max;
  while (size > min && (lines(size) * size * lineHeight > boxH || Math.max(...words.map((w) => w.length), 1) * size * charW > boxW * 1.02)) size -= 2;
  return Math.max(min, size);
};
