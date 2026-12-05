// Decisiones de estilo derivadas del tema (SIN React): lo que un diseno.json no dice se deduce de lo que sí dice.
import type { Tema } from "../spec";

/** Peso de los titulares: el indicado; si no, 300 si el diseño trae esa fuente y, si no la trae, la más gruesa. */
export const pesoTitulos = (tema: Tema): number | undefined => {
  if (tema.tipografia.titulos?.peso) return tema.tipografia.titulos.peso;
  const pesos = tema.fuentes.filter((f) => f.familia === tema.tipografias.titulos && f.estilo === "normal").map((f) => f.peso);
  if (!pesos.length || pesos.includes(300)) return undefined;
  return Math.max(...pesos);
};

/** Estilo «suave»: degradados, esquinas redondas y composición centrada. */
export const esSuave = (tema: Tema) => tema.graficos.estilo === "degradado" && (tema.formas.radio === "pildora" || tema.formas.radio === "redondeado");

export const ambienteDe = (tema: Tema): "ninguno" | "luces" | "cielo" | "noche" => (tema.ambiente !== "auto" ? tema.ambiente : esSuave(tema) ? "luces" : "ninguno");

export const degradadoCss = (tema: Tema, oscuro: string, claro: string): string => {
  const d = tema.degradado;
  return d
    ? `linear-gradient(${d.angulo}deg, ${d.paradas.map((p) => `${p.color} ${p.en}%`).join(", ")})`
    : `linear-gradient(100deg, ${oscuro} 0%, ${claro} 100%)`;
};

/** Letra a letra y rebote a la vez: titular fijo con una ola al empezar. */
export const usaOla = (tema: Tema) => tema.animacionTexto.includes("ola") || (tema.animacionTexto.includes("letra_a_letra") && tema.animacionTexto.includes("rebote"));
