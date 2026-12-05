/**
 * Maquetas de interfaz animadas (SIN React): props y momentos de cada evento. Los mismos momentos los usan el dibujo
 * (components/maquetas.tsx) y quien coloca los efectos de sonido, para que coincidan.
 */
import { z } from "zod";
import type { ComponenteMeta } from "./componentes";

const txt = (max: number) => z.string().min(1).max(max);
const opt = (max: number) => z.string().max(max).optional();

/** Cabecera común: etiqueta [01], titular con palabra clave y subtítulo. */
const cabecera = {
  titulo: opt(80).describe("Titular corto sobre la maqueta"),
  destacadas: z.array(z.string().max(30)).max(4).default([]).describe("Palabras del titular a resaltar"),
  etiqueta: opt(32),
  numero: opt(6).describe("p. ej. 01 o 24/7"),
  subtitulo: opt(90),
};
const maqueta = <S extends z.ZodRawShape>(forma: S) => z.object({ ...cabecera, ...forma });

export const MensajesProps = maqueta({
  nombre: txt(24).default("Mensajes"),
  hora: opt(8),
  items: z.array(z.object({ autor: txt(24), texto: txt(60) })).min(2).max(6),
  estado: opt(16).describe("Rótulo de cada mensaje atendido; sin él quedan sin leer"),
  contador: z.number().int().min(0).max(999).optional(),
});
export const ChatProps = maqueta({
  nombre: txt(28),
  estado: opt(28),
  hora: opt(8),
  mensajes: z.array(z.object({ de: z.enum(["cliente", "negocio"]), texto: txt(110) })).min(2).max(6),
  confirmacion: opt(40),
  noche: z.boolean().default(false).describe("Cielo nocturno con luna"),
});
export const CalendarioProps = maqueta({
  dias: z.array(txt(4)).min(3).max(7),
  horas: z.array(txt(6)).min(3).max(6),
  citas: z.array(z.object({ dia: z.number().int().min(0).max(6), hora: z.number().int().min(0).max(5), nombre: txt(14), detalle: opt(16) })).min(2).max(14),
  aviso: opt(60),
});
export const BuscadorProps = maqueta({
  nombre: txt(24).default("Buscador"),
  consulta: txt(40),
  resultados: z.array(z.object({ titulo: txt(40), detalle: opt(60) })).min(1).max(4),
  destacado: z.number().int().min(0).max(3).default(0),
});
export const LlamadaProps = maqueta({
  nombre: txt(28),
  estado: txt(28).default("Llamada entrante"),
  frases: z.array(txt(80)).max(3).default([]),
});
export const ChecklistProps = maqueta({
  items: z.array(txt(40)).min(2).max(7),
  tachar: z.boolean().default(false).describe("Tacha cada tarea al completarla"),
  progreso: opt(24).describe("Rótulo de la barra de progreso"),
});
export const HojaCalculoProps = maqueta({
  columnas: z.array(txt(14)).min(2).max(4),
  filas: z.array(z.array(z.string().max(16))).min(2).max(7),
  errores: z.array(z.object({ fila: z.number().int().min(0).max(6), columna: z.number().int().min(0).max(3) })).max(8).default([]),
  aviso: opt(40),
});
export const FacturaProps = maqueta({
  documento: txt(24).default("Factura"),
  campos: z.array(z.object({ nombre: txt(20), valor: txt(24) })).min(2).max(5),
  destino: txt(28).default("Contabilidad"),
  estado: txt(24).default("Registrada"),
});
export const WebProps = maqueta({
  url: txt(40),
  titular: txt(40),
  boton: txt(20),
  pasos: z.array(txt(16)).min(2).max(3),
  estado: txt(12).default("Online"),
});
export const RelojArenaProps = maqueta({
  desde: z.number().min(0).max(9999).default(0),
  hasta: z.number().min(0).max(9999),
  unidad: opt(10),
});
export const AntesDespuesProps = maqueta({
  rotuloAntes: txt(16).default("Antes"),
  antes: z.array(txt(32)).min(2).max(5),
  rotuloDespues: txt(16).default("Después"),
  despues: z.array(txt(32)).min(2).max(5),
  resultado: opt(32),
});

const meta = (id: string, nombre: string, descripcion: string, propsSchema: z.ZodType): ComponenteMeta => ({ id, nombre, descripcion, propsSchema, categoria: "texto", estado: "nuevo", minMedios: 0 });

export const MAQUETAS: ComponenteMeta[] = [
  meta("mensajes", "Bandeja de mensajes", "Móvil con mensajes que van llegando, contador y estado de cada uno.", MensajesProps),
  meta("chat", "Chat", "Conversación entre cliente y negocio, con confirmación; opción de noche con luna.", ChatProps),
  meta("calendario", "Calendario de reservas", "Agenda semanal que se va llenando de citas.", CalendarioProps),
  meta("buscador", "Buscador", "Se escribe una búsqueda y aparecen resultados; un cursor elige uno.", BuscadorProps),
  meta("llamada", "Llamada", "Pantalla de llamada con onda de voz y frases.", LlamadaProps),
  meta("checklist", "Checklist", "Tareas o pasos que se marcan (y tachan), con barra de progreso.", ChecklistProps),
  meta("hoja_calculo", "Hoja de cálculo", "Tabla que se rellena y señala celdas con errores.", HojaCalculoProps),
  meta("factura_contabilidad", "Factura a contabilidad", "Los datos de un documento pasan solos a otro sistema.", FacturaProps),
  meta("web_montandose", "Web montándose", "Navegador en el que una web se monta por pasos.", WebProps),
  meta("reloj_arena", "Reloj de arena", "Reloj de arena que cae mientras sube una cifra de tiempo perdido.", RelojArenaProps),
  meta("antes_despues", "Antes y después", "Dos columnas comparadas: el desorden de antes y la lista resuelta.", AntesDespuesProps),
];

const serie = (n: number, desde: number, paso: number, tipo: Evento["tipo"]): Evento[] => Array.from({ length: n }, (_, i) => ({ tipo, enS: Math.round((desde + i * paso) * 1000) / 1000 }));

export interface Evento {
  tipo: "pop" | "tick" | "ding" | "error";
  /** Segundos desde el inicio de la escena. */
  enS: number;
}

const SALIDA_BUCLE_S = 0.4;
/** Opacidad al final de cada vuelta de un bucle. `tS`: tiempo local de una escena que empieza en `desdeS` dentro del periodo. */
export const salidaBucle = (periodoS: number, desdeS: number, tS: number) => Math.max(0, Math.min(1, (periodoS - desdeS - tS) / SALIDA_BUCLE_S));

/** Momentos de una maqueta. `duracionS`: la de su escena (también en un bucle); los eventos se reparten dentro. */
export const eventosDe = (componente: string, props: Record<string, unknown>, duracionS: number): Evento[] => {
  const largo = (k: string) => (Array.isArray(props[k]) ? (props[k] as unknown[]).length : 0);
  /** `n` eventos entre 0,4 s y el 70 % de la escena, nunca más separados que `max`. */
  const reparto = (n: number, tipo: Evento["tipo"], max = 0.6, desde = 0.4) => serie(n, desde, Math.min(max, Math.max(0.05, (duracionS * 0.7 - desde) / Math.max(1, n - 1))), tipo);
  const fin = (tipo: Evento["tipo"]): Evento => ({ tipo, enS: Math.round(duracionS * 0.76 * 1000) / 1000 });
  switch (componente) {
    case "mensajes": return reparto(largo("items"), "pop");
    case "chat": return [...reparto(largo("mensajes"), "pop", 0.8), ...(props.confirmacion ? [fin("ding")] : [])];
    case "calendario": return reparto(largo("citas"), "pop", 0.35);
    case "buscador": return reparto(largo("resultados"), "tick", 0.3, Math.min(1.8, duracionS * 0.4));
    case "llamada": return reparto(largo("frases"), "pop", 0.9, 0.9);
    case "checklist": return [...reparto(largo("items"), "tick", 0.7, 0.7), fin("ding")];
    case "hoja_calculo": return reparto(largo("errores"), "error", 0.2, Math.min(1.6, duracionS * 0.4));
    case "factura_contabilidad": return [...reparto(largo("campos"), "tick", 0.5, 0.9), fin("ding")];
    case "web_montandose": return [...reparto(largo("pasos"), "pop", 1.2, 0.8), fin("ding")];
    case "reloj_arena": return [];
    case "antes_despues": return [...reparto(largo("despues"), "tick", 0.6, 1), ...(props.resultado ? [fin("ding")] : [])];
    // Un «pop» cuando aparece cada etiqueta.
    case "escena_voxel": {
      const etiquetas = (props.escena as { etiquetas?: { desde?: number }[] } | undefined)?.etiquetas ?? [];
      return etiquetas.map((e): Evento => ({ tipo: "pop", enS: Math.round((e.desde ?? 0.2) * duracionS * 1000) / 1000 }));
    }
    default: return [];
  }
};
