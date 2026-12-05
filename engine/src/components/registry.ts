import type React from "react";
import { COMPONENTES_META, ComponenteMeta } from "../spec";
import { CierreCta } from "./cierre";
import { CartelPausa, Cortinilla, Diagrama } from "./curso";
import { Objeto3d } from "./objeto3d";
import { Panorama } from "./panorama";
import { EscenaVoxelC } from "./voxel";
import { AntesDespues, Buscador, Calendario, Chat, Checklist, FacturaContabilidad, HojaCalculo, Llamada, Mensajes, RelojArena, WebMontandose } from "./maquetas";
import { AnilloProgreso, BarrasAntesDespues, CifraGigante, KpiDelta, TablaAnimada } from "./datos";
import { CapturaMovil, CapturaNavegador, ImagenPantallaCompleta } from "./medios";
import { CitaTestimonio, ListaNumerada, Titular } from "./texto";

export type ComponenteDef = ComponenteMeta & { component: React.FC<any> };

/** id → React. Cada id debe existir en COMPONENTES_META (src/spec/componentes.ts); lo comprueba un test. */
const IMPLEMENTACIONES: Record<string, React.FC<any>> = {
  titular: Titular,
  cifra_gigante: CifraGigante,
  anillo_progreso: AnilloProgreso,
  barras_antes_despues: BarrasAntesDespues,
  imagen_pantalla_completa: ImagenPantallaCompleta,
  captura_movil: CapturaMovil,
  captura_navegador: CapturaNavegador,
  lista_numerada: ListaNumerada,
  cita_testimonio: CitaTestimonio,
  kpi_delta: KpiDelta,
  tabla_animada: TablaAnimada,
  cierre_cta: CierreCta,
  mensajes: Mensajes,
  chat: Chat,
  calendario: Calendario,
  buscador: Buscador,
  llamada: Llamada,
  checklist: Checklist,
  hoja_calculo: HojaCalculo,
  factura_contabilidad: FacturaContabilidad,
  web_montandose: WebMontandose,
  reloj_arena: RelojArena,
  antes_despues: AntesDespues,
  escena_voxel: EscenaVoxelC,
  cortinilla: Cortinilla,
  cartel_pausa: CartelPausa,
  diagrama: Diagrama,
  objeto3d: Objeto3d,
  panorama: Panorama,
};

export const REGISTRO: Record<string, ComponenteDef> = Object.fromEntries(
  Object.entries(COMPONENTES_META).map(([id, meta]) => {
    const component = IMPLEMENTACIONES[id];
    if (!component) throw new Error(`Componente «${id}» declarado en el catálogo sin implementación React`);
    return [id, { ...meta, component }];
  }),
);
