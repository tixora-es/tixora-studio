// Qué falta para poder generar. Lo comparten la guía y la pantalla de crear.
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export function useSetup() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const folderOk = settings.data?.designsDirOk === true;
  const designs = useQuery({ queryKey: ['designs'], queryFn: api.designs, enabled: folderOk });
  const all = designs.data?.designs ?? [];
  /** Diseños con los que se puede crear algo (vídeo, historias o carrusel). */
  const usable = all.filter((d) => d.ok && d.info && (d.info.video || Object.keys(d.info.series ?? {}).length > 0));
  const openai = settings.data?.keys.openai.configured === true;
  const elevenlabs = settings.data?.keys.elevenlabs.configured === true;
  return {
    settings: settings.data,
    error: settings.error ?? designs.error,
    loading: !settings.data || (folderOk && !designs.data),
    openai,
    elevenlabs,
    folderOk,
    designs: all,
    usable,
    /** ElevenLabs solo hace falta si el vídeo lleva voz. */
    canCreate: openai && folderOk && usable.length > 0,
  };
}
