import type { ProjectState, ProjectView } from './api';

export const STATE_LABEL: Record<ProjectState, string> = {
  borrador: 'Borrador',
  en_cola: 'En cola',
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
  ['en_cola', 'planificando', 'voz', 'renderizando'].includes(p.estado);

export const projectTitle = (p: ProjectView) => p.titulo ?? (p.encargo.length > 60 ? `${p.encargo.slice(0, 60)}…` : p.encargo);

export const formatDate = (iso: string) => new Date(iso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' });
