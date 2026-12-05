// Qué falta para poder generar. Lo comparten la guía y la pantalla de crear.
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export function useSetup() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const folderOk = settings.data?.designsDirOk === true;
  const designs = useQuery({ queryKey: ['designs'], queryFn: api.designs, enabled: folderOk });
  const all = designs.data?.designs ?? [];
  /** Diseños de la carpeta con los que se puede crear algo (vídeo, historias o carrusel). */
  const usable = all.filter((d) => d.ok && d.info && (d.info.video || Object.keys(d.info.series ?? {}).length > 0));
  /** El diseño libre siempre está disponible (con la carpeta elegida): la app es usable sin diseños. */
  const libre = designs.data?.libre;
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
    libre,
    /** Con el diseño libre no hace falta ningún diseño. ElevenLabs solo si el vídeo lleva voz. */
    canCreate: openai && folderOk,
  };
}
