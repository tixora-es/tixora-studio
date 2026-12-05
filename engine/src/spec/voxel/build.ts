// Datos -> bloques colocados en el mundo. Puro y determinista.
import { LIBRERIA, type Bloque, type Modelo } from "./library";
import { LIMITES, type EscenaVoxel, type LibreriaId, type Objeto, type Parte } from "./schema";

export type V3 = [number, number, number];
export interface Caja3 { min: V3; max: V3 }
export interface Colocado {
  objeto: Objeto;
  modelo: Modelo;
  /** Origen del modelo en el mundo. */
  base: V3;
  /** Caja en coordenadas del modelo. */
  local: Caja3;
  /** Caja en el mundo. */
  caja: Caja3;
}

const MAX_CELDAS = 150_000;
const celda = (x: number, y: number, z: number) => `${x},${y},${z}`;
const esLibreria = (id: string): id is LibreriaId => Object.hasOwn(LIBRERIA, id);

/** Expande las partes de un modelo nuevo. `presupuesto` acota el trabajo ante datos desmesurados. */
function expandir(partes: Parte[], origen: V3, salida: Map<string, Bloque>, presupuesto: { n: number }) {
  for (const p of partes) {
    const veces = p.repetir?.veces ?? 1;
    for (let r = 0; r < veces; r++) {
      const paso = p.repetir?.paso ?? { x: 0, y: 0, z: 0 };
      const at: V3 = [origen[0] + p.pos.x + paso.x * r, origen[1] + p.pos.y + paso.y * r, origen[2] + p.pos.z + paso.z * r];
      const propio = new Map<string, Bloque>();
      if (p.tipo === "grupo") expandir(p.partes, at, propio, presupuesto);
      else {
        const poner = (x: number, y: number, z: number) => propio.set(celda(x, y, z), { x, y, z, c: p.color });
        const gastar = (n: number) => {
          presupuesto.n -= n;
          if (presupuesto.n < 0) throw new Error("demasiados bloques: usa piezas más pequeñas o menos repeticiones");
        };
        if (p.tipo === "caja" || p.tipo === "tejado") {
          const { x: w, y: h, z: d } = p.tam;
          gastar(w * h * d);
          for (let j = 0; j < h; j++) {
            // El tejado a dos aguas se estrecha en x a medida que sube.
            const recorte = p.tipo === "tejado" ? Math.floor((j * w) / (2 * h)) : 0;
            for (let i = recorte; i < w - recorte; i++) for (let k = 0; k < d; k++) poner(at[0] + i, at[1] + j, at[2] + k);
          }
        } else {
          const rad = p.radio;
          const alto = p.tipo === "cilindro" ? p.alto : 2 * rad;
          gastar(4 * rad * rad * alto);
          for (let j = 0; j < alto; j++)
            for (let i = -rad; i < rad; i++)
              for (let k = -rad; k < rad; k++) {
                const dy = p.tipo === "esfera" ? j + 0.5 - rad : 0;
                if ((i + 0.5) ** 2 + (k + 0.5) ** 2 + dy ** 2 <= rad * rad) poner(at[0] + i, at[1] + j - (p.tipo === "esfera" ? rad : 0), at[2] + k);
              }
        }
      }
      for (const b of propio.values()) {
        salida.set(celda(b.x, b.y, b.z), b);
        if (p.espejo) {
          const m = p.espejo === "x" ? { ...b, x: -b.x - 1 } : { ...b, z: -b.z - 1 };
          salida.set(celda(m.x, m.y, m.z), m);
        }
      }
      if (salida.size > LIMITES.bloques) throw new Error(`un modelo supera ${LIMITES.bloques} bloques`);
    }
  }
}

export function modeloNuevo(partes: Parte[]): Modelo {
  const salida = new Map<string, Bloque>();
  expandir(partes, [0, 0, 0], salida, { n: MAX_CELDAS });
  const bloques = [...salida.values()];
  return { bloques, apoyo: bloques.reduce((m, b) => Math.max(m, b.y + 1), 0) };
}

/** Quita los bloques que no se ven (rodeados por sus seis caras). */
export function superficie(bloques: Bloque[]): Bloque[] {
  const set = new Set(bloques.map((b) => celda(b.x, b.y, b.z)));
  return bloques.filter((b) => ![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([i, j, k]) => set.has(celda(b.x + i!, b.y + j!, b.z + k!))));
}

export function cajaDe(bloques: { x: number; y: number; z: number }[]): Caja3 {
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  for (const b of bloques) {
    [b.x, b.y, b.z].forEach((v, i) => {
      min[i] = Math.min(min[i]!, v);
      max[i] = Math.max(max[i]!, v + 1);
    });
  }
  return { min, max };
}

/** Punto del modelo -> mundo (giro en torno a y, igual que three). */
export function alMundo(o: Pick<Objeto, "giro" | "escala">, base: V3, p: V3): V3 {
  const a = (o.giro * Math.PI) / 180;
  const [x, y, z] = [p[0] * o.escala, p[1] * o.escala, p[2] * o.escala];
  return [base[0] + x * Math.cos(a) + z * Math.sin(a), base[1] + y, base[2] - x * Math.sin(a) + z * Math.cos(a)];
}

export const esquinas = (c: Caja3): V3[] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? c.max[0] : c.min[0], i & 2 ? c.max[1] : c.min[1], i & 4 ? c.max[2] : c.min[2]]);
export const unir = (cajas: Caja3[]): Caja3 =>
  cajas.reduce((a, b) => ({ min: a.min.map((v, i) => Math.min(v, b.min[i]!)) as V3, max: a.max.map((v, i) => Math.max(v, b.max[i]!)) as V3 }));

export interface Montaje { colocados: Colocado[]; errores: string[] }

/** Construye los modelos y coloca los objetos (resuelve `sobre`). Los errores se devuelven, no se lanzan. */
export function montar(escena: EscenaVoxel): Montaje {
  const errores: string[] = [];
  const propios = new Map<string, Modelo | null>();
  for (const m of escena.modelos) {
    if (esLibreria(m.id)) errores.push(`modelos.${m.id}: ese id ya es de la biblioteca, usa otro`);
    if (propios.has(m.id)) errores.push(`modelos.${m.id}: id repetido`);
    try {
      propios.set(m.id, modeloNuevo(m.partes));
    } catch (e) {
      propios.set(m.id, null);
      errores.push(`modelos.${m.id}: ${(e as Error).message}`);
    }
  }
  const objetos = new Map<string, Objeto>();
  for (const o of escena.objetos) {
    if (objetos.has(o.id)) errores.push(`objetos.${o.id}: id repetido`);
    objetos.set(o.id, o);
  }
  const hechos = new Map<string, Colocado | null>();
  const colocar = (o: Objeto, visto: Set<string>): Colocado | null => {
    const ya = hechos.get(o.id);
    if (ya !== undefined) return ya;
    const modelo = esLibreria(o.modelo) ? LIBRERIA[o.modelo].crear(o) : propios.get(o.modelo);
    if (!modelo) {
      if (!propios.has(o.modelo)) errores.push(`objetos.${o.id}.modelo: «${o.modelo}» no existe (ni en la biblioteca ni en modelos)`);
      hechos.set(o.id, null);
      return null;
    }
    let base: V3 = [o.x, o.flota ? o.y : 0, o.z];
    if (o.sobre) {
      const padre = objetos.get(o.sobre);
      if (!padre || padre === o || visto.has(o.sobre)) errores.push(`objetos.${o.id}.sobre: «${o.sobre}» no es un objeto sobre el que apoyar`);
      else {
        const p = colocar(padre, new Set([...visto, o.id]));
        if (p) {
          const alto = p.modelo.apoyo ?? p.local.max[1];
          base = [o.x, p.base[1] + alto * padre.escala, o.z];
          // El apoyo tiene que estar debajo.
          if (o.x < p.caja.min[0] - 0.5 || o.x > p.caja.max[0] + 0.5 || o.z < p.caja.min[2] - 0.5 || o.z > p.caja.max[2] + 0.5)
            errores.push(`objetos.${o.id}: está «sobre» ${o.sobre} pero su x,z caen fuera de él (x ${Math.round(p.caja.min[0])}..${Math.round(p.caja.max[0])}, z ${Math.round(p.caja.min[2])}..${Math.round(p.caja.max[2])})`);
        }
      }
    }
    const local = cajaDe(modelo.bloques);
    const caja = cajaDe(esquinas(local).map((c) => alMundo(o, base, c)).map(([x, y, z]) => ({ x, y, z })));
    // cajaDe suma una celda al máximo: aquí son puntos.
    caja.max = caja.max.map((v) => v - 1) as V3;
    const colocado = { objeto: o, modelo, base, local, caja };
    hechos.set(o.id, colocado);
    return colocado;
  };
  const colocados = [...objetos.values()].flatMap((o) => colocar(o, new Set()) ?? []);
  return { colocados, errores };
}
