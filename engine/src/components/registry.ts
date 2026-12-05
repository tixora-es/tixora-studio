import type React from "react";
import { COMPONENTES_META, ComponenteMeta } from "../spec";
import { CierreCta } from "./cierre";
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
};

export const REGISTRO: Record<string, ComponenteDef> = Object.fromEntries(
  Object.entries(COMPONENTES_META).map(([id, meta]) => {
    const component = IMPLEMENTACIONES[id];
    if (!component) throw new Error(`Componente «${id}» declarado en el catálogo sin implementación React`);
    return [id, { ...meta, component }];
  }),
);
