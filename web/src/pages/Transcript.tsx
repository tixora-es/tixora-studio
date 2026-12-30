// Vídeo propio: revisar y corregir lo que se ha entendido antes (o después) de montar.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '../components/Button';
import { ErrorBox, Loading } from '../components/Page';
import { api, type ProjectView } from '../lib/api';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function TranscriptEditor({ project }: { project: ProjectView }) {
  const queryClient = useQueryClient();
  const review = project.estado === 'revision';
  const [open, setOpen] = useState(review);
  const transcript = useQuery({
    queryKey: ['transcript', project.id, project.estado], queryFn: () => api.transcript(project.id), enabled: open, retry: false,
  });
  const [edited, setEdited] = useState<Record<number, string>>({});
  const save = useMutation({
    mutationFn: () => api.correct(project.id, transcript.data!.frases.map((f, i) => edited[i] ?? f.texto)),
    onSuccess: () => {
      setEdited({});
      setOpen(false);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['project', project.id] }),
  });
  if (!open) {
    return (
      <div className="st-actions">
        <button type="button" className="ct-again" onClick={() => setOpen(true)}>Corregir los subtítulos</button>
      </div>
    );
  }
  const changed = Object.keys(edited).length > 0;
  return (
    <section aria-label="Transcripción" className="fr-box">
      <h2 className="ct-form-title">{review ? 'Revisa lo que has dicho' : 'Corregir los subtítulos'}</h2>
      <p className="st-help">
        {review
          ? 'Corrige nombres o palabras mal entendidas. Los gráficos se planifican con este texto.'
          : 'Se vuelve a montar el vídeo con el texto corregido; los gráficos se quedan como están.'}
      </p>
      {transcript.isLoading && <Loading />}
      {transcript.error && <ErrorBox title="No se puede leer la transcripción" error={transcript.error} />}
      {transcript.data && (
        <form className="ct-form" noValidate onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="ct-fields">
            {transcript.data.frases.map((f, i) => (
              <div className="ct-fg ct-full" key={i}>
                <label htmlFor={`tr-${i}`} className="ct-label font-label">{clock(f.inicio)}</label>
                <input id={`tr-${i}`} className="ct-field" value={edited[i] ?? f.texto} maxLength={600} onChange={(e) => setEdited({ ...edited, [i]: e.target.value })} />
              </div>
            ))}
          </div>
          <div className="st-actions">
            <Button type="submit" disabled={save.isPending || (!review && !changed)}>
              {save.isPending ? 'Guardando…' : review ? 'Montar el vídeo' : 'Guardar y volver a montar'}
            </Button>
          </div>
          {save.error && <ErrorBox title="No se ha podido guardar" error={save.error} />}
        </form>
      )}
    </section>
  );
}
