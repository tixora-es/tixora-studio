// Validación geométrica de una escena: apoyo, solapes, límites, encuadre y texto legible. Los mensajes vuelven a la IA.
import { alMundo, montar, superficie, type Colocado, type V3 } from "./build";
import { encuadrar, escalaEnPantalla, planosOrdenados, posicionCamara, proyectar, zonaDe, type Pose3, type Zona } from "./camera";
import { LIBRERIA, type Cara } from "./library";
import { EscenaVoxelSchema, LIMITES, type EscenaVoxel, type EstiloVoxel, type LibreriaId } from "./schema";

export interface Lienzo { estilo: EstiloVoxel; ancho: number; alto: number }

/** Bloques de un modelo nuevo que no están unidos (ni en diagonal) a lo que apoya en el suelo. */
function sueltos(bloques: { x: number; y: number; z: number }[]): number {
  const quedan = new Set(bloques.map((b) => `${b.x},${b.y},${b.z}`));
  const suelo = bloques.reduce((m, b) => Math.min(m, b.y), Infinity);
  const pila = bloques.filter((b) => b.y === suelo).map((b) => [b.x, b.y, b.z] as V3);
  for (const [x, y, z] of pila) quedan.delete(`${x},${y},${z}`);
  while (pila.length) {
    const [x, y, z] = pila.pop()!;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          if (quedan.delete(`${x + i},${y + j},${z + k}`)) pila.push([x + i, y + j, z + k]);
  }
  return quedan.size;
}

function celdasMundo(c: Colocado, x = c.objeto.x, z = c.objeto.z): Set<string> {
  const base: V3 = [x, c.base[1], z];
  const out = new Set<string>();
  const n = Math.max(1, Math.ceil(c.objeto.escala));
  for (const b of c.modelo.bloques)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        for (let k = 0; k < n; k++) {
          const p = alMundo(c.objeto, base, [b.x + (i + 0.5) / n, b.y + (j + 0.5) / n, b.z + (k + 0.5) / n]);
          out.add(`${Math.floor(p[0])},${Math.floor(p[1])},${Math.floor(p[2])}`);
        }
  return out;
}

const apoyados = (a: Colocado, b: Colocado) => a.objeto.sobre === b.objeto.id || b.objeto.sobre === a.objeto.id;
const solape = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  for (const k of a) if (b.has(k)) n++;
  return n > Math.max(8, 0.05 * Math.min(a.size, b.size));
};

const centroAlto = (c: Colocado): V3 => [(c.caja.min[0] + c.caja.max[0]) / 2, c.caja.max[1], (c.caja.min[2] + c.caja.max[2]) / 2];
export { centroAlto };

/** Parte de un objeto que se ve (muestreo de su caja) y tamaño en pantalla (fracción del ancho o del alto). */
function enPlano(c: Colocado, pose: Pose3, zona: Zona, aspecto: number) {
  let dentro = 0;
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < 27; i++) {
    const f = [i % 3, Math.floor(i / 3) % 3, Math.floor(i / 9)].map((v) => v / 2);
    const p = proyectar(c.caja.min.map((v, j) => v + (c.caja.max[j]! - v) * f[j]!) as V3, pose, zona, aspecto);
    xs.push(p.x);
    ys.push(p.y);
    if (p.prof > 1 && p.x >= 0 && p.x <= 1 && p.y >= 0.08 && p.y <= 0.97) dentro++;
  }
  return { visible: dentro / 27, tamano: Math.max((Math.max(...xs) - Math.min(...xs)) * aspecto, Math.max(...ys) - Math.min(...ys)) };
}

/** ¿Corta el segmento a→b la caja? */
function cruza(a: V3, b: V3, min: V3, max: V3): boolean {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = b[i]! - a[i]!;
    if (Math.abs(d) < 1e-6) {
      if (a[i]! < min[i]! || a[i]! > max[i]!) return false;
      continue;
    }
    const u = (min[i]! - a[i]!) / d, v = (max[i]! - a[i]!) / d;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return false;
  }
  return true;
}

/** Fracción del texto de una pantalla que otros objetos tapan desde la cámara, y quién. */
function tapado(c: Colocado, otros: Colocado[], pose: Pose3): { parte: number; por: string[] } {
  const cara = c.modelo.cara!;
  const camara = posicionCamara(pose);
  const por = new Set<string>();
  let n = 0;
  // Solo la franja central, que es donde está el texto.
  for (const fx of [0.2, 0.35, 0.5, 0.65, 0.8])
    for (const fy of [0.15, 0.32, 0.5, 0.68, 0.85]) {
      const punto = alMundo(c.objeto, c.base, [cara.x + cara.w * fx, cara.y + cara.h * fy, cara.z]);
      const delante = otros.filter((o) => cruza(camara, punto, o.caja.min, o.caja.max));
      delante.forEach((o) => por.add(o.objeto.id));
      if (delante.length) n++;
    }
  return { parte: n / 25, por: [...por] };
}

const MAX_ERRORES = 12;
const MUESTRAS = 90;
/** Parte máxima de un objeto que otros pueden tapar en el plano en que mejor se ve. */
const MAX_TAPADO = 0.45;
const clave = (x: number, y: number, z: number) => `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;

/**
 * Parte de un objeto que los demás tapan: desde una muestra de sus bloques se avanza hacia la cámara por las celdas
 * ocupadas. Lo que el propio objeto ya esconde no cuenta, ni lo que apoya en él o le sirve de apoyo.
 */
function oculto(c: Colocado, duenos: Map<string, string[]>, apoyo: Set<string>, pose: Pose3): { parte: number; por: string[] } {
  const bloques = superficie(c.modelo.bloques);
  const paso = Math.max(1, bloques.length / MUESTRAS);
  const camara = posicionCamara(pose);
  const quien = new Map<string, number>();
  let vistas = 0, tapadas = 0;
  for (let i = 0; i < bloques.length; i += paso) {
    const b = bloques[Math.floor(i)]!;
    const p = alMundo(c.objeto, c.base, [b.x + 0.5, b.y + 0.5, b.z + 0.5]);
    const d = camara.map((v, j) => v - p[j]!) as V3;
    const largo = Math.hypot(...d);
    let primero: string | null = null;
    // 120 unidades cubren de sobra la escena (x, z entre -40 y 40).
    for (let t = c.objeto.escala + 0.4; t < Math.min(largo, 120); t += 0.7) {
      const ids = duenos.get(clave(p[0] + (d[0] / largo) * t, p[1] + (d[1] / largo) * t, p[2] + (d[2] / largo) * t));
      primero = ids?.find((id) => !apoyo.has(id)) ?? null;
      if (primero) break;
    }
    if (primero === c.objeto.id) continue;
    vistas++;
    if (primero) {
      tapadas++;
      quien.set(primero, (quien.get(primero) ?? 0) + 1);
    }
  }
  return { parte: vistas ? tapadas / vistas : 0, por: [...quien].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id]) => id) };
}

/** Tamaño de letra (unidades del modelo) del texto de una cara. */
export const letraDeCara = (cara: Cara, lineas: string[]) =>
  Math.min((cara.h / Math.max(3, lineas.length + 0.5)) * 0.62, (cara.w * 0.9) / (Math.max(...lineas.map((l) => l.length), 1) * 0.56));

export function validarGeometria(escena: EscenaVoxel, lienzo: Lienzo): string[] {
  return comprobar(escena, lienzo).slice(0, MAX_ERRORES);
}

function comprobar(escena: EscenaVoxel, lienzo: Lienzo): string[] {
  const { colocados, errores } = montar(escena);
  const porId = new Map(colocados.map((c) => [c.objeto.id, c]));
  const existe = (id: string, donde: string) => {
    if (!escena.objetos.some((o) => o.id === id)) errores.push(`${donde}: no hay ningún objeto «${id}»`);
  };

  // Antes de nada: una escena desmesurada no se analiza (costaría segundos).
  const visibles = new Map<string, number>();
  let bloques = 0;
  for (const c of colocados) {
    const id = Object.hasOwn(LIBRERIA, c.objeto.modelo) ? c.objeto.id : `modelo:${c.objeto.modelo}`;
    if (!visibles.has(id)) visibles.set(id, superficie(c.modelo.bloques).length);
    bloques += visibles.get(id)!;
  }
  if (bloques > LIMITES.bloques) return [`la escena tiene ${bloques} bloques visibles (máximo ${LIMITES.bloques}): quita o reduce objetos`, ...errores];

  // Modelos nuevos: sin piezas en el aire.
  for (const m of escena.modelos) {
    const usado = colocados.find((c) => c.objeto.modelo === m.id);
    if (!usado) continue;
    if (usado.local.min[1] !== 0) errores.push(`modelos.${m.id}: su punto más bajo está en y=${usado.local.min[1]}; tiene que apoyar en y=0`);
    const n = sueltos(usado.modelo.bloques);
    if (n) errores.push(`modelos.${m.id}: ${n} bloques flotan sin unirse al resto del modelo`);
    if (usado.local.max.some((v, i) => v - usado.local.min[i]! > 48)) errores.push(`modelos.${m.id}: mide más de 48 bloques`);
  }

  for (const c of colocados) {
    const o = c.objeto;
    const lib = Object.hasOwn(LIBRERIA, o.modelo) ? LIBRERIA[o.modelo as LibreriaId] : undefined;
    if (o.flota && lib && !lib.flota) errores.push(`objetos.${o.id}: ${o.modelo} no puede flotar`);
    if (!o.flota && o.y > 0) errores.push(`objetos.${o.id}: y=${o.y} lo deja en el aire; usa y=0, «sobre» o «flota»`);
    if (o.flota && o.sobre) errores.push(`objetos.${o.id}: «flota» y «sobre» a la vez`);
    if (o.pose === "sentado" && o.modelo === "persona") {
      const asiento = o.sobre ? porId.get(o.sobre)?.objeto.modelo : undefined;
      if (asiento !== "silla" && asiento !== "sofa") errores.push(`objetos.${o.id}: «sentado» necesita sobre = una silla o un sofá`);
    }
    if (o.lineas?.length && !lib?.texto) errores.push(`objetos.${o.id}.lineas: solo admiten texto pantalla, movil, panel y documento`);
    if (o.animaciones.some((a) => a.tipo === "mover" && !a.hacia)) errores.push(`objetos.${o.id}: la animación «mover» necesita «hacia»`);
  }
  const flotando = colocados.filter((c) => c.objeto.flota && c.base[1] > 0).length;
  if (flotando > 4) errores.push(`demasiados objetos flotando (${flotando}, máximo 4)`);

  // Solapes, en la posición inicial y en la final de los que se mueven.
  const celdas = colocados.map((c) => celdasMundo(c));
  const destino = colocados.map((c) => {
    const a = c.objeto.animaciones.find((x) => x.tipo === "mover" && x.hacia);
    return a?.hacia ? celdasMundo(c, a.hacia.x, a.hacia.z) : null;
  });
  for (let i = 0; i < colocados.length; i++)
    for (let j = i + 1; j < colocados.length; j++) {
      const a = colocados[i]!, b = colocados[j]!;
      if (apoyados(a, b)) continue;
      if (solape(celdas[i]!, celdas[j]!)) errores.push(`objetos ${a.objeto.id} y ${b.objeto.id} se solapan: sepáralos en x o z`);
      else if (solape(destino[i] ?? celdas[i]!, destino[j] ?? celdas[j]!)) errores.push(`objetos ${a.objeto.id} y ${b.objeto.id} acaban solapados tras «mover»`);
    }

  escena.camara.forEach((p, i) => p.mirar.forEach((id) => existe(id, `camara[${i}].mirar`)));
  escena.luces.acentos.forEach((a) => existe(a.objeto, "luces.acentos"));
  escena.conexiones.forEach((c) => {
    existe(c.de, "conexiones.de");
    existe(c.a, "conexiones.a");
  });
  escena.etiquetas.forEach((e) => existe(e.objeto, "etiquetas"));
  if (!colocados.length) return errores;

  // Encuadre.
  const zona = zonaDe(lienzo.estilo, lienzo.ancho, lienzo.alto);
  const aspecto = lienzo.ancho / lienzo.alto;
  const planos = planosOrdenados(escena);
  const poses = planos.map((p) => encuadrar(p, colocados, zona, aspecto));
  if (planos[0]!.desde > 0.001) errores.push("camara: el primer plano debe empezar en desde = 0");
  const duenos = new Map<string, string[]>();
  colocados.forEach((c, i) => {
    for (const k of celdas[i]!) duenos.set(k, [...(duenos.get(k) ?? []), c.objeto.id]);
  });
  for (const c of colocados) {
    const enCuadro = poses.filter((p) => enPlano(c, p, zona, aspecto).visible >= 0.65);
    const apoyo = new Set(colocados.filter((x) => x !== c && apoyados(c, x)).map((x) => x.objeto.id));
    const tapados = enCuadro.map((p) => oculto(c, duenos, apoyo, p)).sort((a, b) => a.parte - b.parte);
    if (tapados.length && tapados[0]!.parte > MAX_TAPADO)
      errores.push(`oclusión: ${tapados[0]!.por.join(", ")} tapa el ${Math.round(tapados[0]!.parte * 100)} % de ${c.objeto.id}; sepáralos, adelanta ${c.objeto.id} o cambia el giro o la altura de la cámara`);
    const vistas = poses.map((p) => enPlano(c, p, zona, aspecto)).filter((v) => v.visible >= 0.65);
    if (!vistas.length) errores.push(`encuadre: ${c.objeto.id} no se ve entero en ningún plano; añade un plano general (mirar: [])`);
    else if (Math.max(...vistas.map((v) => v.tamano)) < 0.045) errores.push(`encuadre: ${c.objeto.id} se ve diminuto; acerca los objetos entre sí o dale un plano propio`);
    const o = c.objeto;
    if (o.lineas?.length && c.modelo.cara) {
      const cara = c.modelo.cara;
      const centro = alMundo(o, c.base, [cara.x + cara.w / 2, cara.y + cara.h / 2, cara.z]);
      const tamanos = poses.map((pose) => {
          const p = proyectar(centro, pose, zona, aspecto);
          const deFrente = Math.cos(((o.giro - pose.giro) * Math.PI) / 180);
          return p.x > 0.05 && p.x < 0.95 && p.y > 0.05 && p.y < 0.95 && deFrente > 0.6 ? letraDeCara(cara, o.lineas!) * o.escala * escalaEnPantalla(p.prof) * lienzo.alto * deFrente : 0;
      });
      const px = Math.max(...tamanos);
      const minimo = (22 * Math.min(lienzo.ancho, lienzo.alto)) / 1080;
      // En algún plano en que se lee no puede haber nada delante.
      const otros = colocados.filter((x) => x !== c && x.objeto.sobre !== o.id && o.sobre !== x.objeto.id);
      const vistas = poses.filter((_, i) => tamanos[i]! >= minimo).map((pose) => tapado(c, otros, pose));
      if (vistas.length && vistas.every((v) => v.parte > 0.12)) errores.push(`texto tapado en ${o.id}: ${vistas[0]!.por.join(", ")} queda delante; apártalo o cambia el giro de la cámara`);
      if (px < minimo) errores.push(`texto ilegible en ${o.id}: dale un plano propio (mirar: ["${o.id}"]) con giro parecido al suyo, textos más cortos o más escala`);
    }
  }
  escena.etiquetas.forEach((e) => {
    const c = porId.get(e.objeto);
    if (!c) return;
    // El plano activo cuando la etiqueta lleva un momento en pantalla.
    const i = planos.reduce((n, p, j) => (p.desde <= Math.min(0.95, e.desde + 0.1) ? j : n), 0);
    const p = proyectar(centroAlto(c), poses[i]!, zona, aspecto);
    if (p.x < 0.04 || p.x > 0.96 || p.y < 0.15 || p.y > 0.9) errores.push(`etiqueta «${e.texto}»: ${e.objeto} queda fuera del plano activo en desde = ${e.desde}; cambia el plano o el momento`);
  });
  if (new Set(escena.etiquetas.map((e) => e.objeto)).size !== escena.etiquetas.length) errores.push("etiquetas: como mucho una por objeto");
  return errores;
}

/** Valida datos sin tipar: forma y geometría. */
export function validarEscena(raw: unknown, lienzo: Lienzo): string[] {
  const parsed = EscenaVoxelSchema.safeParse(raw);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.map(String).join(".")}: ${i.message}`);
  return validarGeometria(parsed.data, lienzo);
}
