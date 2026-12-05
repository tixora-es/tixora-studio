// Qué falta para poder generar. Lo comparten la guía y la pantalla de crear.
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export function useSetup() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const folderOk = settings.data?.designsDirOk === true;
  const designs = useQuery({ queryKey: ['designs'], queryFn: api.designs, enabled: folderOk });
  const videoDesigns = designs.data?.designs.filter((d) => d.ok && d.info?.video) ?? [];
  const openai = settings.data?.keys.openai.configured === true;
  const elevenlabs = settings.data?.keys.elevenlabs.configured === true;
  return {
    settings: settings.data,
    error: settings.error ?? designs.error,
    loading: !settings.data || (folderOk && !designs.data),
    openai,
    elevenlabs,
    folderOk,
    videoDesigns,
    /** ElevenLabs solo hace falta si el vídeo lleva voz. */
    canCreate: openai && folderOk && videoDesigns.length > 0,
  };
}
