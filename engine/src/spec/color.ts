export type RGBA = [number, number, number, number];

export const parseHex = (hex: string): RGBA => {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
};
const toHex = (v: number) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0");
export const rgbToHex = ([r, g, b]: RGBA) => `#${toHex(r)}${toHex(g)}${toHex(b)}`;

export const luminance = (hex: string) => {
  const [r, g, b] = parseHex(hex).map((v, i) => {
    if (i === 3) return v;
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};
/** Primer candidato con contraste ≥ min sobre `bg`; si ninguno llega, el de mayor contraste. */
export const bestInk = (bg: string, candidates: string[], min = 4.5) => {
  const ok = candidates.find((c) => contrast(bg, c) >= min);
  if (ok) return ok;
  return [...candidates].sort((a, b) => contrast(bg, b) - contrast(bg, a))[0];
};
export const withAlpha = (hex: string, a: number) => {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};
export const mix = (a: string, b: string, t: number) => {
  const A = parseHex(a), B = parseHex(b);
  return rgbToHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t, 1]);
};
