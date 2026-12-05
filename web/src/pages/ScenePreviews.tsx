// Voxel: fotogramas de cada escena para revisar antes del render, con la opción de rehacer una sola.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, LinkButton } from '../components/Button';
import { ErrorBox } from '../components/Page';
import { api, type ProjectView } from '../lib/api';
import { useObjectUrl } from '../lib/object-url';
import { isActive } from '../lib/projects';

function SceneCard({ project, n, file }: { project: ProjectView; n: number; file: string }) {
  const queryClient = useQueryClient();
  const [changes, setChanges] = useState('');
  const image = useQuery({ queryKey: ['scene', project.id, n, file], queryFn: () => api.scenePreview(project.id, n), staleTime: Infinity });
  const url = useObjectUrl(image.data);
  const redo = useMutation({
    mutationFn: () => api.redoScene(project.id, n, changes),
    onSuccess: () => setChanges(''),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['project', project.id] }),
  });
  const busy = isActive(project) || redo.isPending;
  return (
    <li className="fr-box" aria-label={`Escena ${n}`}>
      {url ? <img src={url} alt={`Fotograma de la escena ${n}`} style={{ width: '100%', maxWidth: 270, display: 'block' }} /> : <p className="st-help">{image.error ? 'No disponible.' : 'Cargando…'}</p>}
      <form className="ct-form" noValidate onSubmit={(e) => { e.preventDefault(); redo.mutate(); }}>
        <div className="ct-fg">
          <label htmlFor={`sc-${n}`} className="ct-label font-label">Qué cambiar en la escena {n} (opcional)</label>
          <input id={`sc-${n}`} className="ct-field" value={changes} maxLength={600} onChange={(e) => setChanges(e.target.value)} />
        </div>
        <div className="st-actions">
          <LinkButton type="submit" disabled={busy}>Rehacer la escena {n}</LinkButton>
        </div>
      </form>
      {redo.error && <ErrorBox title="No se ha podido rehacer" error={redo.error} />}
    </li>
  );
}

export function ScenePreviews({ project }: { project: ProjectView }) {
  const queryClient = useQueryClient();
  const approve = useMutation({
    mutationFn: () => api.approve(project.id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['project', project.id] }),
  });
  return (
    <section aria-label="Vista previa de las escenas">
      <h2 className="ct-form-title">Escenas</h2>
      {project.estado === 'revision' && project.error && <ErrorBox title="Se conserva la escena anterior" error={project.error} />}
      {project.estado === 'revision' && (
        <>
          <p className="st-help">Revisa los fotogramas. Aún no se ha grabado la voz ni montado el vídeo.</p>
          <div className="st-actions">
            <Button disabled={approve.isPending} onClick={() => approve.mutate()}>Montar el vídeo</Button>
          </div>
        </>
      )}
      {approve.error && <ErrorBox title="No se ha podido montar" error={approve.error} />}
      <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 24, listStyle: 'none', padding: 0 }}>
        {project.vista.map((v) => <SceneCard key={v.n} project={project} n={v.n} file={v.file} />)}
      </ul>
    </section>
  );
}
