import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, LinkButton } from '../components/Button';
import { ErrorBox } from '../components/Page';
import { api, type ProjectView } from '../lib/api';
import { saveBlob } from '../lib/download';
import { useObjectUrl } from '../lib/object-url';
import { isActive, ROLE_LABEL } from '../lib/projects';

type Piece = ProjectView['piezas'][number];

function Media({ id, piece }: { id: string; piece: Piece }) {
  const { data, error, refetch } = useQuery({
    queryKey: ['piece', id, piece.salida], queryFn: () => api.pieceFile(id, piece.n), staleTime: Infinity, gcTime: 0,
  });
  const url = useObjectUrl(data);
  const label = `Pieza ${piece.n}`;
  if (error) {
    return (
      <ErrorBox title={`No se puede abrir la pieza ${piece.n}`} error={error}>
        <LinkButton onClick={() => refetch()}>Reintentar</LinkButton>
      </ErrorBox>
    );
  }
  if (!url) return <div className="se-shot"><span role="status">Cargando…</span></div>;
  return (
    <>
      <div className="se-shot">
        {piece.salida!.endsWith('.png')
          ? <img src={url} alt={label} />
          : <video src={url} controls playsInline preload="auto" aria-label={label} />}
      </div>
      <a className="ct-again" href={url} download={`${id}-${piece.salida}`} aria-label={`Descargar la pieza ${piece.n}`}>
        Descargar {piece.salida!.endsWith('.png') ? 'PNG' : 'MP4'}
      </a>
    </>
  );
}

function Card({ project, piece, total }: { project: ProjectView; piece: Piece; total: number }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const redo = useMutation({
    mutationFn: () => api.redoPiece(project.id, piece.n, text.trim()),
    onSuccess: () => { setOpen(false); setText(''); },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      return queryClient.invalidateQueries({ queryKey: ['project', project.id] });
    },
  });
  const busy = isActive(project);
  const redoing = busy && project.rehacer?.n === piece.n;
  const field = `redo-${piece.n}`;

  return (
    <li className="ds-card" aria-label={`Pieza ${piece.n} de ${total}`}>
      <p className="ds-chips">
        <span className="sc-chip font-label">[ {piece.n}/{total} ]</span>
        {piece.rol && <span className="sc-chip font-label chip-off">[ {ROLE_LABEL[piece.rol]} ]</span>}
        {redoing && <span className="sc-chip font-label">[ Rehaciendo ]</span>}
      </p>
      {piece.salida
        ? <Media id={project.id} piece={piece} />
        : <div className="se-shot"><span>{busy ? 'En preparación' : 'Sin hacer'}</span></div>}
      {!busy && project.estado !== 'borrador' && (
        open ? (
          <form className="ct-form se-redo" onSubmit={(e) => { e.preventDefault(); redo.mutate(); }}>
            <label htmlFor={field} className="ct-label font-label">Qué cambiar (opcional)</label>
            <textarea id={field} className="ct-field ct-textarea" rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
            <p className="cr-note">Solo se rehace esta pieza. Gasta créditos.</p>
            <div className="st-actions">
              <Button type="submit" disabled={redo.isPending}>Rehacer</Button>
              <LinkButton onClick={() => setOpen(false)}>Cerrar</LinkButton>
            </div>
          </form>
        ) : (
          <LinkButton onClick={() => setOpen(true)} aria-label={`Rehacer la pieza ${piece.n}`}>Rehacer esta pieza</LinkButton>
        )
      )}
      {redo.error && <ErrorBox title="No se ha podido rehacer" error={redo.error} />}
    </li>
  );
}

export function SeriesView({ project }: { project: ProjectView }) {
  const done = project.piezas.filter((p) => p.salida).length;
  const total = project.serie!.total;
  const zip = useMutation({
    mutationFn: () => api.zip(project.id),
    onSuccess: (blob) => saveBlob(blob, `${project.id}-${project.producto}.zip`),
  });
  if (!project.piezas.length) return null;
  return (
    <section className="se" aria-labelledby="se-title">
      <h2 id="se-title" className="ct-form-title">Piezas ({done} de {total})</h2>
      {done > 0 && (
        <div className="st-actions">
          <Button disabled={zip.isPending} onClick={() => zip.mutate()}>{zip.isPending ? 'Preparando…' : 'Descargar todo (ZIP)'}</Button>
          <a className="ct-again" href="/crear">Crear otro</a>
        </div>
      )}
      {zip.error && <ErrorBox title="No se ha podido descargar" error={zip.error} />}
      <ul className="ds-grid">
        {project.piezas.map((piece) => <Card key={piece.n} project={project} piece={piece} total={total} />)}
      </ul>
    </section>
  );
}
