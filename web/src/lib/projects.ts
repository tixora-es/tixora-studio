import type { ProjectState, ProjectView } from './api';

export const STATE_LABEL: Record<ProjectState, string> = {
  borrador: 'Borrador',
  en_cola: 'En cola',
  transcribiendo: 'Transcribiendo',
  planificando: 'Escribiendo el guion',
  voz: 'Grabando la voz',
  renderizando: 'Montando',
  revision: 'Por revisar',
  completado: 'Listo',
  error: 'Con error',
  cancelado: 'Cancelado',
};

export const PRODUCT_LABEL = { video: 'Vídeo', historia: 'Historias', carrusel: 'Carrusel' } as const;
export const ROLE_LABEL = { portada: 'Portada', intermedia: 'Intermedia', cierre: 'Cierre' } as const;

export const isActive = (p: Pick<ProjectView, 'estado'>) =>
  ['en_cola', 'transcribiendo', 'planificando', 'voz', 'renderizando'].includes(p.estado);

export const projectTitle = (p: ProjectView) => p.titulo ?? (!p.encargo && p.original ? p.original.name : p.encargo.length > 60 ? `${p.encargo.slice(0, 60)}…` : p.encargo);

/** Con un vídeo propio la IA no escribe guion: decide los gráficos. */
export const stateLabel = (p: Pick<ProjectView, 'estado' | 'original'>) =>
  p.original && p.estado === 'planificando' ? 'Planificando los gráficos' : p.original && p.estado === 'renderizando' ? 'Renderizando' : STATE_LABEL[p.estado];

export const formatDate = (iso: string) => new Date(iso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });
