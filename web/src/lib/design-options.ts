// Opciones del editor de diseños y su texto en pantalla. Los tipos vienen del servidor: si falta una, no compila.
import type { Draft } from './api';

type Estilo = Draft['estilo'];
type Logo = Draft['logo'];

export const FORMATS: Record<Draft['formato'], string> = {
  '9:16': 'Vertical 9:16',
  '4:5': 'Retrato 4:5',
  '1:1': 'Cuadrado 1:1',
  '16:9': 'Horizontal 16:9',
  '21:9': 'Panorámico 21:9',
};
export const PRODUCT_TYPES: Record<Draft['tipos'][number], string> = { video: 'Vídeo', historia: 'Historias', carrusel: 'Carrusel' };
export const RADII: Record<Estilo['radio'], string> = { cuadrado: 'Cuadrado', suave: 'Suave', redondeado: 'Redondeado', pildora: 'Píldora' };
export const BUTTONS: Record<Estilo['boton'], string> = { solido: 'Sólido', contorno: 'Contorno', flecha: 'Con flecha', texto: 'Solo texto' };
export const TRANSITIONS: Record<Estilo['transicion'], string> = {
  ninguna: 'Sin transición', corte: 'Corte', fundido: 'Fundido', cortina: 'Cortina', deslizar: 'Deslizar', empujar: 'Empujar',
  cortina_lateral: 'Cortina lateral', cortina_circular: 'Cortina circular', giro: 'Giro', zoom: 'Zoom', desenfoque: 'Desenfoque',
  glitch: 'Glitch', reloj: 'Reloj',
};
export const LOGO_MODES: Record<Logo['modo'], string> = {
  nunca: 'No mostrar', todas: 'En todas las escenas', inicio_final: 'Al inicio y al final', ia: 'Cuando decida la IA',
};
export const LOGO_POSITIONS: Record<Logo['posicion'], string> = {
  arriba_derecha: 'Arriba a la derecha', arriba_izquierda: 'Arriba a la izquierda', abajo_izquierda: 'Abajo a la izquierda', arriba_centro: 'Arriba centrado', abajo_centro: 'Abajo centrado',
  abajo_derecha: 'Abajo a la derecha', centro: 'Centro',
};
/** Tipografías que se incluyen con la app (SIL OFL). */
export const INCLUDED_FONTS = ['Figtree', 'Questrial', 'Space Mono'] as const;
export const COLOR_FIELDS = [
  ['fondo', 'Fondo'], ['secundario', 'Secundario'], ['acento', 'Acento'], ['acento2', 'Acento 2'], ['texto', 'Texto'],
] as const;
