// Cámara: cada plano encuadra unos objetos y la distancia se calcula para que quepan en la zona libre del fotograma.
import { esquinas, unir, type Caja3, type Colocado, type V3 } from "./build";
import type { EscenaVoxel, EstiloVoxel, Plano } from "./schema";

export const FOV = 30;
const TAN = Math.tan((FOV * Math.PI) / 360);
/** Duración del paso de un plano al siguiente. */
export const PASO_S = 0.7;

/** Zona del fotograma (fracciones) donde van los objetos: deja sitio a subtítulos, titular y logo. */
/** Franja donde se encuadran los objetos; se aparta del titular y de la tarjeta para que no los tapen. */
export function zonaDe(estilo: EstiloVoxel, ancho: number, alto: number, hay: { titular?: boolean; tarjeta?: boolean } = {}) {
  if (ancho > alto) return { x0: 0.1, x1: hay.tarjeta ? 0.62 : 0.9, y0: hay.titular ? 0.3 : 0.2, y1: 0.9 };
  if (estilo === "portada") return { x0: 0.07, x1: 0.93, y0: hay.tarjeta ? 0.53 : 0.45, y1: hay.tarjeta ? 0.8 : 0.78 };
  return { x0: 0.06, x1: 0.94, y0: hay.titular ? 0.36 : 0.3, y1: hay.tarjeta ? 0.69 : 0.76 };
}
export type Zona = ReturnType<typeof zonaDe>;

export interface Pose3 { objetivo: V3; distancia: number; giro: number; altura: number }

const resta = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const punto = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function ejes(giro: number, altura: number) {
  const a = (giro * Math.PI) / 180, e = (altura * Math.PI) / 180;
  /** De la cámara al objetivo. */
  const f: V3 = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)];
  const r: V3 = [Math.cos(a), 0, -Math.sin(a)];
  const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { f, r, u };
}

export const posicionCamara = (p: Pose3): V3 => {
  const { f } = ejes(p.giro, p.altura);
  return resta(p.objetivo, [f[0] * p.distancia, f[1] * p.distancia, f[2] * p.distancia]);
};

export function encuadrar(plano: Plano, colocados: Colocado[], zona: Zona, aspecto: number): Pose3 {
  const elegidos = plano.mirar.length ? colocados.filter((c) => plano.mirar.includes(c.objeto.id)) : colocados;
  const cajas = (elegidos.length ? elegidos : colocados).map((c) => c.caja);
  const caja: Caja3 = cajas.length ? unir(cajas) : { min: [-5, 0, -5], max: [5, 10, 5] };
  const objetivo = caja.min.map((v, i) => (v + caja.max[i]!) / 2) as V3;
  const { f, r, u } = ejes(plano.giro, plano.altura);
  const tx = TAN * aspecto * (zona.x1 - zona.x0), ty = TAN * (zona.y1 - zona.y0);
  let d = 10;
  // Caja a caja (no la unión): encuadre más ajustado.
  for (const q of cajas.flatMap(esquinas).map((c) => resta(c, objetivo))) d = Math.max(d, Math.abs(punto(q, r)) / tx - punto(q, f), Math.abs(punto(q, u)) / ty - punto(q, f));
  return { objetivo, distancia: d / plano.zoom, giro: plano.giro, altura: plano.altura };
}

/** Punto del mundo -> fracciones del fotograma (0..1) y profundidad. */
export function proyectar(p: V3, pose: Pose3, zona: Zona, aspecto: number) {
  const { f, r, u } = ejes(pose.giro, pose.altura);
  const q = resta(p, pose.objetivo);
  const prof = pose.distancia + punto(q, f);
  return {
    x: (zona.x0 + zona.x1) / 2 + punto(q, r) / (2 * prof * TAN * aspecto),
    y: (zona.y0 + zona.y1) / 2 - punto(q, u) / (2 * prof * TAN),
    prof,
  };
}
/** Fracción de la altura del fotograma que ocupa una unidad a esa profundidad. */
export const escalaEnPantalla = (prof: number) => 1 / (2 * prof * TAN);

export const planosOrdenados = (escena: EscenaVoxel) => [...escena.camara].sort((a, b) => a.desde - b.desde);

const suave = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
/** Pose en el instante `t` (s) de una escena de `dur` segundos, con paso suave entre planos y una deriva leve. */
export function poseEn(poses: Pose3[], planos: Plano[], t: number, dur: number): Pose3 {
  let actual = poses[0]!;
  for (let i = 1; i < poses.length; i++) {
    const k = suave(Math.max(0, Math.min(1, (t - planos[i]!.desde * dur) / PASO_S)));
    const b = poses[i]!;
    const mezcla = (x: number, y: number) => x + (y - x) * k;
    actual = {
      objetivo: actual.objetivo.map((v, j) => mezcla(v, b.objetivo[j]!)) as V3,
      distancia: mezcla(actual.distancia, b.distancia),
      giro: mezcla(actual.giro, b.giro),
      altura: mezcla(actual.altura, b.altura),
    };
  }
  const p = dur > 0 ? t / dur : 0;
  return { ...actual, giro: actual.giro + (p - 0.5) * 5, distancia: actual.distancia * (1.015 - 0.03 * p) };
}
