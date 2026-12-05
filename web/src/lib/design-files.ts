// Ficheros de un diseño que el editor muestra: los ya guardados (se piden al servidor) o los pendientes de subir.
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from './api';
import { useObjectUrl } from './object-url';

export type FileRef = string | File | null;

/** URL para mostrar una imagen del diseño o un fichero elegido y aún sin subir. */
export function useFileUrl(folder: string | undefined, ref: FileRef): string | undefined {
  const saved = typeof ref === 'string' && folder !== undefined;
  const { data } = useQuery({
    queryKey: ['design-asset', folder, ref], queryFn: () => api.designAsset(folder!, ref as string), enabled: saved, gcTime: 0,
  });
  return useObjectUrl(ref instanceof File ? ref : saved ? data : undefined);
}

/** Registra en el navegador las tipografías subidas para que la maqueta las use. */
export function useUploadedFonts(folder: string | undefined, fonts: { familia: string; peso: number; ref: FileRef }[]) {
  const key = fonts.map((f) => `${f.familia}|${f.peso}|${f.ref instanceof File ? `${f.ref.name}:${f.ref.size}` : f.ref}`).join(';');
  useEffect(() => {
    const added: FontFace[] = [];
    let cancelled = false;
    void (async () => {
      for (const font of fonts) {
        try {
          const blob = font.ref instanceof File ? font.ref : folder && typeof font.ref === 'string' ? await api.designAsset(folder, font.ref) : null;
          if (!blob || cancelled) continue;
          const face = new FontFace(font.familia, await blob.arrayBuffer(), { weight: String(font.peso) });
          await face.load();
          if (cancelled) return;
          document.fonts.add(face);
          added.push(face);
        } catch {
          // una tipografía que el navegador no lee: la maqueta usa la de reserva
        }
      }
    })();
    return () => {
      cancelled = true;
      for (const face of added) document.fonts.delete(face);
    };
    // `key` resume el contenido de `fonts`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, key]);
}
