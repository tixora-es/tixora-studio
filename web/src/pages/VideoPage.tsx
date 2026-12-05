import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button, LinkButton } from '../components/Button';
import { ErrorBox, Loading, Page } from '../components/Page';
import { Progress, StateChip } from '../components/ProjectStatus';
import { api, type ProjectView } from '../lib/api';
import { go } from '../lib/nav';
import { useObjectUrl } from '../lib/object-url';
import { formatDate, isActive, PRODUCT_LABEL, projectTitle, STATE_LABEL } from '../lib/projects';
import { useSetup } from '../lib/setup';
import { SeriesView } from './SeriesView';

function Player({ project }: { project: ProjectView }) {
  const file = project.salidas.at(-1)!;
  const { data, error, refetch } = useQuery({
    queryKey: ['video', project.id, file], queryFn: () => api.video(project.id), staleTime: Infinity, gcTime: 0,
  });
  const url = useObjectUrl(data);
  const [broken, setBroken] = useState(false);

  if (error) {
    return (
      <ErrorBox title="No se puede abrir el vídeo" error={error}>
        <LinkButton onClick={() => refetch()}>Reintentar</LinkButton>
      </ErrorBox>
    );
  }
  if (!url) return <p role="status" className="ct-lead">Cargando el vídeo…</p>;
  return (
    <>
      <video className="vd-player" src={url} controls playsInline preload="auto" onError={() => setBroken(true)} aria-label="Vídeo generado" />
      {broken && <p role="alert" className="ct-err">Este navegador no puede reproducirlo. Descárgalo y ábrelo con tu reproductor.</p>}
      <div className="st-actions">
        <a className="ct-btn" href={url} download={`${project.id}-${file}`}>
          <span>[ Descargar MP4 ]</span>
          <span className="ct-btn-box" aria-hidden="true"><img src="/flecha-contactar.svg" alt="" width={21} height={20} /></span>
        </a>
        <a className="ct-again" href="/crear">Crear otro</a>
      </div>
    </>
  );
}

export function VideoPage({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const { data: p, error, refetch } = useQuery({
    queryKey: ['project', id],
    queryFn: () => api.project(id),
    refetchInterval: (query) => (query.state.data && isActive(query.state.data) ? 1000 : false),
  });
  const action = useMutation({
    mutationFn: (name: 'generate' | 'cancel' | 'retry') => api[name](id),
    // También si falla: el estado puede haber cambiado entretanto.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      return queryClient.invalidateQueries({ queryKey: ['project', id] });
    },
  });
  const remove = useMutation({ mutationFn: () => api.removeDraft(id), onSuccess: () => go('/videos') });
  const actionError = action.error ?? remove.error;
  const { designs } = useSetup();
  const series = p !== undefined && p.producto !== 'video';
  const heading = p ? projectTitle(p) : undefined;
  useEffect(() => {
    if (heading) document.title = `${heading} · Tixora Studio`;
  }, [heading]);

  if (!p) {
    return (
      <Page eyebrow="PROYECTO" title="Tu proyecto">
        {error ? (
          <ErrorBox title="No se ha podido abrir el proyecto" error={error}>
            <LinkButton onClick={() => refetch()}>Reintentar</LinkButton>
            <a className="ct-again" href="/videos">Ver todos los vídeos</a>
          </ErrorBox>
        ) : <Loading />}
      </Page>
    );
  }

  const rows = [
    ['Diseño', designs.find((d) => d.folder === p.diseno)?.info?.nombre ?? p.diseno],
    ['Creado', formatDate(p.creado)],
    ...(p.serie
      ? [
          ['Piezas', String(p.serie.total)],
          ['Tipo de pieza', { imagen: 'Imágenes', animacion: `Clips de ${p.duracionS} s`, mixto: `Imágenes y clips de ${p.duracionS} s` }[p.serie.formato]],
          ['Numeración', p.serie.numeracion ? 'Sí' : 'No'],
        ]
      : [['Duración pedida', `${p.duracionS} s`]]),
    ['Voz', p.voz ? (p.subtitulos ? 'Sí, con subtítulos' : 'Sí') : 'No'],
    ['Adjuntos', p.adjuntos.length ? p.adjuntos.map((a) => a.name).join(', ') : 'Ninguno'],
  ];

  return (
    <Page
      eyebrow={PRODUCT_LABEL[p.producto].toUpperCase()}
      mainFirst
      title={<span className="vd-title">{projectTitle(p)}</span>}
      aside={
        <>
          <ul className="ct-table vd-data">
            {rows.map(([label, value]) => (
              <li key={label}><div className="ct-row"><span className="ct-row-l">{label}</span><span className="ct-row-v">{value}</span></div></li>
            ))}
          </ul>
          <p className="ct-diag"><strong>Encargo.</strong> <span className="vd-brief">{p.encargo}</span></p>
        </>
      }
    >
      <p className="vd-state" role="status" aria-label={`Estado: ${STATE_LABEL[p.estado]}`}><StateChip estado={p.estado} /></p>
      {error && <ErrorBox title="Se ha perdido la conexión con el estudio" error={error}><LinkButton onClick={() => refetch()}>Reintentar</LinkButton></ErrorBox>}
      {isActive(p) && (
        <>
          <h2 className="ct-form-title">{STATE_LABEL[p.estado]}…</h2>
          <Progress value={p.progreso} label={series ? 'Progreso de la serie' : 'Progreso del vídeo'} />
          <p className="st-help">
            {p.estado === 'en_cola' ? 'Empezará cuando termine el anterior.' : 'Puedes cerrar esta página: el estudio sigue trabajando mientras esté abierto.'}
          </p>
          <div className="st-actions">
            <LinkButton disabled={action.isPending} onClick={() => action.mutate('cancel')}>Cancelar la generación</LinkButton>
          </div>
        </>
      )}
      {p.estado === 'completado' && p.salidas.length > 0 && <Player project={p} />}
      {series && <SeriesView project={p} />}
      {(p.estado === 'error' || p.estado === 'cancelado') && (
        <>
          {p.estado === 'error'
            ? <ErrorBox title="No se ha podido generar" error={p.error ?? 'Ha fallado la generación.'} />
            : <p className="ct-success-msg">Has cancelado esta generación.</p>}
          <p className="st-help">Al reintentar se aprovecha lo ya guardado (guion, voz y piezas hechas) cuando es posible; si no, vuelve a gastar créditos.</p>
          <div className="st-actions">
            <Button disabled={action.isPending} onClick={() => action.mutate('retry')}>Reintentar</Button>
            <a className="ct-again" href="/ajustes">Revisar ajustes</a>
          </div>
        </>
      )}
      {p.estado === 'borrador' && (
        <>
          <p className="ct-success-msg">Esto todavía no se ha generado.</p>
          <div className="st-actions">
            <Button disabled={action.isPending || remove.isPending} onClick={() => action.mutate('generate')}>Generar</Button>
            <LinkButton disabled={action.isPending || remove.isPending} onClick={() => remove.mutate()}>Descartar borrador</LinkButton>
          </div>
        </>
      )}
      {actionError && <ErrorBox title="No se ha podido hacer" error={actionError} />}
    </Page>
  );
}
