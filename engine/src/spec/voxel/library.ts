// Biblioteca de modelos reutilizables, generados como bloques. Frente hacia +z; base en y=0; centrados en x=0, z=0.
import type { ColorVoxel, LibreriaId, Objeto, Pose } from "./schema";

export interface Bloque { x: number; y: number; z: number; c: ColorVoxel }
/** Cara plana donde se escribe texto: esquina inferior izquierda, tamaño y profundidad. */
export interface Cara { x: number; y: number; z: number; w: number; h: number; oscura: boolean }
export interface Modelo {
  bloques: Bloque[];
  /** Altura donde apoyan los objetos con `sobre`. */
  apoyo?: number;
  cara?: Cara;
}

type Poner = (x: number, y: number, z: number, w: number, h: number, d: number, c: ColorVoxel) => void;
const construir = (f: (b: Poner) => Omit<Modelo, "bloques"> | void): Modelo => {
  const celdas = new Map<string, Bloque>();
  const extra = f((x0, y0, z0, w, h, d, c) => {
    for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) for (let z = z0; z < z0 + d; z++) celdas.set(`${x},${y},${z}`, { x, y, z, c });
  });
  return { bloques: [...celdas.values()], ...(extra ?? {}) };
};

const persona = (pose: Pose, camisa: ColorVoxel, pantalon: ColorVoxel) =>
  construir((b) => {
    const sentado = pose === "sentado";
    // En «sentado» la cadera está en y=0 (el asiento) y las piernas cuelgan por delante.
    const cadera = sentado ? 0 : 5;
    if (sentado) {
      for (const x of [-3, 1]) {
        b(x, 0, 0, 2, 2, 5, pantalon);
        b(x, -4, 3, 2, 4, 2, pantalon);
        b(x, -4, 3, 2, 1, 3, "negro");
      }
    } else {
      const paso = pose === "camina" ? 1 : 0;
      b(-3, 0, -1 + paso, 2, 5, 2, pantalon);
      b(1, 0, -1 - paso, 2, 5, 2, pantalon);
      b(-3, 0, -1 + paso, 2, 1, 3, "negro");
      b(1, 0, -1 - paso, 2, 1, 3, "negro");
    }
    b(-3, cadera, -2, 6, 6, 3, camisa);
    const hombro = cadera + 6;
    b(-2, hombro, -2, 5, 5, 4, "piel");
    b(-2, hombro + 5, -2, 5, 1, 4, "pelo");
    b(-2, hombro + 1, -3, 5, 5, 1, "pelo");
    b(-1, hombro + 2, 2, 1, 1, 1, "negro");
    b(1, hombro + 2, 2, 1, 1, 1, "negro");
    const abajo = (x: number) => {
      b(x, hombro - 4, -2, 2, 4, 2, camisa);
      b(x, hombro - 5, -2, 2, 1, 2, "piel");
    };
    const arriba = (x: number) => {
      b(x, hombro - 1, -2, 2, 5, 2, camisa);
      b(x, hombro + 4, -2, 2, 2, 2, "piel");
    };
    const frente = (x: number) => {
      b(x, hombro - 2, -2, 2, 2, 5, camisa);
      b(x, hombro - 2, 3, 2, 2, 1, "piel");
    };
    const izq = -5, der = 3;
    if (pose === "brazos_arriba") { arriba(izq); arriba(der); }
    else if (pose === "saluda") { abajo(izq); arriba(der); }
    else if (pose === "senala") { abajo(izq); b(3, hombro - 2, -2, 5, 2, 2, camisa); b(8, hombro - 2, -2, 2, 2, 2, "piel"); }
    else if (pose === "pensando") { abajo(izq); frente(der); b(2, hombro - 1, 2, 2, 2, 2, "piel"); }
    else if (pose === "telefono") { abajo(izq); arriba(der); b(3, hombro + 2, 0, 1, 3, 2, "negro"); }
    else if (pose === "sentado") { frente(izq); frente(der); }
    else { abajo(izq); abajo(der); }
  });

const pantallaPlana = (b: Poner, x: number, y: number, w: number, h: number, marco: ColorVoxel) => b(x, y, -1, w, h, 2, marco);

export interface ModeloLibreria {
  descripcion: string;
  crear: (o: Pick<Objeto, "pose" | "color" | "color2" | "plantas">) => Modelo;
  /** Puede flotar en el aire. */
  flota?: boolean;
  /** Admite `lineas` de texto. */
  texto?: boolean;
}

export const LIBRERIA: Record<LibreriaId, ModeloLibreria> = {
  persona: { descripcion: "persona (usa pose; color = ropa, color2 = pantalón; «sentado» solo con sobre = una silla o sofá)", crear: (o) => persona(o.pose ?? "de_pie", o.color ?? "acento", o.color2 ?? "gris_oscuro") },
  robot: { descripcion: "robot o asistente automático", crear: (o) => construir((b) => {
    const c = o.color ?? "metal";
    b(-3, 0, -2, 2, 3, 3, "gris_oscuro"); b(1, 0, -2, 2, 3, 3, "gris_oscuro");
    b(-4, 3, -3, 8, 6, 5, c); b(-3, 9, -3, 6, 5, 5, c); b(-2, 10, 2, 4, 3, 1, "negro");
    b(-2, 11, 3, 1, 1, 1, o.color2 ?? "acento2"); b(1, 11, 3, 1, 1, 1, o.color2 ?? "acento2");
    b(0, 14, -1, 1, 2, 1, "gris"); b(-1, 16, -2, 3, 1, 3, o.color2 ?? "acento");
    b(-6, 4, -1, 2, 4, 2, "gris"); b(4, 4, -1, 2, 4, 2, "gris");
  }) },
  mesa: { descripcion: "mesa (se pueden poner cosas sobre ella)", crear: (o) => construir((b) => {
    b(-6, 5, -4, 12, 1, 8, o.color ?? "madera");
    for (const x of [-6, 5]) for (const z of [-4, 3]) b(x, 0, z, 1, 5, 1, "madera_oscura");
    return { apoyo: 6 };
  }) },
  escritorio: { descripcion: "escritorio de oficina ancho con cajonera", crear: (o) => construir((b) => {
    b(-9, 6, -4, 18, 1, 8, o.color ?? "madera"); b(-9, 0, -4, 1, 6, 8, "gris_oscuro"); b(4, 0, -4, 5, 6, 7, "gris");
    return { apoyo: 7 };
  }) },
  silla: { descripcion: "silla", crear: (o) => construir((b) => {
    const c = o.color ?? "gris_oscuro";
    b(-3, 3, -3, 6, 1, 6, c); b(-3, 4, -4, 6, 7, 1, c);
    for (const x of [-3, 2]) for (const z of [-3, 2]) b(x, 0, z, 1, 3, 1, "negro");
    return { apoyo: 4 };
  }) },
  sofa: { descripcion: "sofá de espera", crear: (o) => construir((b) => {
    const c = o.color ?? "acento";
    b(-9, 0, -3, 18, 4, 7, c); b(-9, 4, -5, 18, 5, 2, c); b(-9, 0, -5, 18, 4, 2, c); b(-11, 0, -5, 2, 7, 9, c); b(9, 0, -5, 2, 7, 9, c);
    return { apoyo: 4 };
  }) },
  mostrador: { descripcion: "mostrador o barra (se pueden poner cosas encima)", crear: (o) => construir((b) => {
    b(-10, 0, -3, 20, 7, 6, o.color ?? "madera"); b(-11, 7, -4, 22, 1, 8, o.color2 ?? "blanco"); b(-10, 2, 3, 20, 2, 1, "madera_oscura");
    return { apoyo: 8 };
  }) },
  estanteria: { descripcion: "estantería con productos o archivadores", crear: (o) => construir((b) => {
    b(-7, 0, -2, 1, 18, 4, "madera_oscura"); b(6, 0, -2, 1, 18, 4, "madera_oscura");
    const cosas: ColorVoxel[] = [o.color ?? "acento", "terracota", o.color2 ?? "acento2", "amarillo", "blanco"];
    for (let n = 0; n < 4; n++) {
      b(-6, n * 5, -2, 12, 1, 4, "madera_oscura");
      if (n < 3) for (let i = 0; i < 4; i++) b(-5 + i * 3, n * 5 + 1, -1, 2, 2 + ((i + n) % 2), 2, cosas[(i + n * 2) % cosas.length]!);
    }
  }) },
  cama: { descripcion: "cama o camilla", crear: (o) => construir((b) => {
    for (const x of [-9, 8]) for (const z of [-4, 3]) b(x, 0, z, 1, 3, 1, "metal");
    b(-9, 3, -4, 18, 2, 8, "blanco"); b(-9, 5, -3, 4, 1, 6, "gris"); b(-3, 5, -4, 12, 1, 8, o.color ?? "acento2"); b(-10, 0, -4, 1, 9, 8, "metal");
    return { apoyo: 6 };
  }) },
  lampara: { descripcion: "lámpara de pie", crear: (o) => construir((b) => {
    b(-2, 0, -2, 4, 1, 4, "gris_oscuro"); b(-1, 1, -1, 1, 15, 1, "metal"); b(-3, 16, -3, 6, 3, 6, o.color ?? "amarillo");
  }) },
  planta: { descripcion: "planta en maceta", crear: (o) => construir((b) => {
    b(-2, 0, -2, 4, 3, 4, o.color ?? "terracota"); b(-1, 3, -1, 1, 3, 1, "madera_oscura"); b(-3, 5, -2, 6, 3, 4, "planta"); b(-2, 8, -1, 4, 2, 3, "planta");
  }) },
  arbol: { descripcion: "árbol", crear: (o) => construir((b) => {
    b(-1, 0, -1, 2, 7, 2, "madera_oscura"); b(-4, 7, -4, 8, 4, 8, o.color ?? "planta"); b(-3, 11, -3, 6, 3, 6, o.color ?? "planta"); b(-1, 14, -1, 3, 2, 3, o.color ?? "planta");
  }) },
  casa: { descripcion: "casa pequeña con tejado", crear: (o) => construir((b) => {
    b(-7, 0, -5, 14, 9, 10, o.color ?? "arena");
    for (let i = 0; i < 7; i++) b(-8 + i, 9 + i, -6, 16 - 2 * i, 1, 12, o.color2 ?? "terracota");
    b(-2, 0, 5, 4, 6, 1, "madera_oscura"); b(-6, 3, 5, 3, 3, 1, "cristal"); b(3, 3, 5, 3, 3, 1, "cristal");
  }) },
  edificio: { descripcion: "edificio de varias plantas (plantas 2-7)", crear: (o) => construir((b) => {
    const n = o.plantas ?? 4;
    b(-7, 0, -5, 14, n * 5 + 1, 10, o.color ?? "blanco");
    for (let p = 0; p < n; p++) for (const x of [-5, -1, 3]) if (p > 0 || x !== -1) b(x, p * 5 + 2, 4, 2, 2, 1, "cristal");
    b(-1, 0, 4, 3, 4, 1, "madera_oscura"); b(-8, n * 5 + 1, -6, 16, 1, 12, o.color2 ?? "gris");
  }) },
  tienda: { descripcion: "local comercial con toldo y escaparate", crear: (o) => construir((b) => {
    b(-10, 0, -6, 20, 14, 10, o.color ?? "arena"); b(-8, 2, 3, 9, 7, 1, "cristal"); b(3, 0, 3, 5, 9, 1, "madera_oscura");
    for (let i = 0; i < 10; i++) b(-10 + i * 2, 10, 4, 2, 1, 3, i % 2 ? "blanco" : o.color2 ?? "acento");
    b(-6, 12, 4, 12, 2, 1, o.color2 ?? "acento");
  }) },
  coche: { descripcion: "coche", crear: (o) => construir((b) => {
    const c = o.color ?? "acento";
    for (const x of [-7, 4]) for (const z of [-4, 3]) b(x, 0, z, 3, 3, 1, "negro");
    b(-8, 1, -3, 16, 4, 6, c); b(-4, 5, -3, 9, 3, 6, c); b(-3, 5, 2, 3, 2, 1, "cristal"); b(1, 5, 2, 3, 2, 1, "cristal"); b(8, 3, -2, 1, 1, 4, "amarillo");
  }) },
  furgoneta: { descripcion: "furgoneta de reparto", crear: (o) => construir((b) => {
    for (const x of [-9, 6]) for (const z of [-5, 4]) b(x, 0, z, 3, 3, 1, "negro");
    b(-10, 1, -4, 13, 10, 8, o.color ?? "blanco"); b(3, 1, -4, 7, 7, 8, o.color2 ?? "acento"); b(6, 5, 4, 3, 3, 1, "cristal"); b(-8, 5, 4, 9, 2, 1, o.color2 ?? "acento");
  }) },
  caja: { descripcion: "caja de cartón o paquete", crear: (o) => construir((b) => {
    b(-3, 0, -3, 6, 5, 6, o.color ?? "madera"); b(-1, 5, -3, 2, 1, 6, o.color2 ?? "arena"); b(-1, 2, 3, 2, 3, 1, o.color2 ?? "arena");
    return { apoyo: 6 };
  }) },
  monedas: { descripcion: "pilas de monedas (dinero, costes, ahorro)", flota: true, crear: (o) => construir((b) => {
    [[-4, 4], [-1, 7], [2, 10]].forEach(([x, n]) => { for (let i = 0; i < n!; i++) b(x!, i, -1, 3, 1, 3, i % 2 ? "amarillo" : o.color ?? "dorado"); });
  }) },
  pantalla: { descripcion: "monitor sobre su pie, con texto en `lineas`", flota: true, texto: true, crear: (o) => construir((b) => {
    b(-3, 0, -2, 6, 1, 4, "gris_oscuro"); b(-1, 1, -1, 2, 2, 1, "gris_oscuro"); pantallaPlana(b, -8, 3, 16, 11, o.color ?? "negro");
    return { cara: { x: -7, y: 4, z: 1, w: 14, h: 9, oscura: false } };
  }) },
  movil: { descripcion: "móvil gigante de pie, con texto en `lineas`", flota: true, texto: true, crear: (o) => construir((b) => {
    pantallaPlana(b, -6, 0, 12, 22, o.color ?? "negro");
    return { cara: { x: -5, y: 2, z: 1, w: 10, h: 18, oscura: false } };
  }) },
  panel: { descripcion: "panel o cartel flotante, con texto en `lineas`", flota: true, texto: true, crear: (o) => construir((b) => {
    pantallaPlana(b, -9, 0, 18, 11, o.color ?? "acento");
    return { cara: { x: -8, y: 1, z: 1, w: 16, h: 9, oscura: o.color === undefined } };
  }) },
  documento: { descripcion: "hoja de documento vertical, con texto en `lineas`", flota: true, texto: true, crear: (o) => construir((b) => {
    pantallaPlana(b, -6, 0, 12, 15, o.color ?? "blanco");
    return { cara: { x: -5, y: 1, z: 1, w: 10, h: 13, oscura: false } };
  }) },
  lupa: { descripcion: "lupa (buscar, revisar)", flota: true, crear: (o) => construir((b) => {
    const c = o.color ?? "gris_oscuro";
    b(-3, 12, 0, 6, 1, 1, c); b(-3, 5, 0, 6, 1, 1, c); b(-4, 6, 0, 1, 6, 1, c); b(3, 6, 0, 1, 6, 1, c); b(-3, 6, 0, 6, 6, 1, "cristal");
    for (let i = 0; i < 5; i++) b(3 + i, 4 - i, 0, 2, 2, 1, "madera_oscura");
  }) },
};
