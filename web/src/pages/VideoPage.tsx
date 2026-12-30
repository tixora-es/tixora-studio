import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button, ButtonLink, LinkButton } from '../components/Button';
import { ErrorBox, Loading, Page } from '../components/Page';
import { Progress, StateChip } from '../components/ProjectStatus';
import { api, type ProjectView } from '../lib/api';
import { saveBlob } from '../lib/download';
import { go } from '../lib/nav';
import { useObjectUrl } from '../lib/object-url';
import { formatDate, isActive, PRODUCT_LABEL, projectTitle, stateLabel } from '../lib/projects';
import { useSetup } from '../lib/setup';
import { SeriesView } from './SeriesView';
import { ScenePreviews } from './ScenePreviews';
import { TranscriptEditor } from './Transcript';

/** «Diseño libre»: los colores propuestos y la opción de guardarlos como diseño de la carpeta. */
function FreeDesign({ project }: { project: ProjectView }) {
  const queryClient = useQueryClient();
  const libre = project.libre!;
  const [name, setName] = useState(libre.nombre);
  const save = useMutation({
    mutationFn: () => api.saveFreeDesign(project.id, name),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: ['project', project.id] }), queryClient.invalidateQueries({ queryKey: ['designs'] })]),
  });
  return (
    <section className="fr-box" aria-label="Diseño libre">
      <h2 className="ct-form-title">Diseño libre: {libre.nombre}</h2>
      <p className="ds-colors" aria-label="Colores propuestos">{libre.colores.map((c, i) => <span key={i} style={{ background: c }} title={c} />)}</p>
      {libre.guardado ? (
        <p className="st-help" role="status">Guardado como diseño «{libre.guardado}». <a className="ct-again" href={`/disenos/editar?d=${encodeURIComponent(libre.guardado)}`}>Editarlo</a></p>
      ) : (
        <form className="ct-form" noValidate onSubmit={(e) => { e.preventDefault(); if (name.trim()) save.mutate(); }}>
          <div className="ct-fg">
            <label htmlFor="fr-name" className="ct-label font-label">Guardar este estilo como diseño</label>
            <input id="fr-name" className="ct-field" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </div>
          <div className="st-actions"><Button type="submit" disabled={save.isPending || !name.trim()}>{save.isPending ? 'Guardando…' : 'Guardar como diseño'}</Button></div>
          {save.error && <ErrorBox title="No se ha podido guardar" error={save.error} />}
        </form>
      )}
    </section>
  );
}

function Player({ project }: { project: ProjectView }) {
  const file = project.salidas.at(-1)!;
  const { data, error, refetch } = useQuery({
    queryKey: ['video', project.id, file], queryFn: () => api.video(project.id), staleTime: Infinity, gcTime: 0,
  });
  const url = useObjectUrl(data);
  const [broken, setBroken] = useState(false);
  const alpha = file.endsWith('.webm');
  const mov = useMutation({
    mutationFn: () => api.videoMov(project.id),
    onSuccess: (blob) => saveBlob(blob, `${project.id}-${file.replace(/webm$/, 'mov')}`),
  });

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
      <video className={alpha ? 'vd-player vd-alpha' : 'vd-player'} src={url} loop={alpha} muted={alpha} controls playsInline preload="auto" onError={() => setBroken(true)} aria-label="Vídeo generado" />
      {broken && <p role="alert" className="ct-err">Este navegador no puede reproducirlo. Descárgalo y ábrelo con tu reproductor.</p>}
      <div className="st-actions">
        <a className="ct-btn" href={url} download={`${project.id}-${file}`}>
          <span>[ Descargar {alpha ? 'WebM' : 'MP4'} ]</span>
          <span className="ct-btn-box" aria-hidden="true"><img src="/flecha-contactar.svg" alt="" width={21} height={20} /></span>
        </a>
        {alpha && <LinkButton disabled={mov.isPending} onClick={() => mov.mutate()}>Descargar MOV (ProRes con alfa)</LinkButton>}
        <a className="ct-again" href="/crear">Crear otro</a>
      </div>
      {mov.error && <ErrorBox title="No se ha podido descargar" error={mov.error} />}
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
    ['Diseño', p.diseno === '_libre' ? `Diseño libre${p.libre ? `: ${p.libre.nombre}` : ''}` : (designs.find((d) => d.folder === p.diseno)?.info?.nombre ?? p.diseno)],
    ['Creado', formatDate(p.creado)],
    ...(p.serie
      ? [
          ['Piezas', String(p.serie.total)],
          ['Tipo de pieza', { imagen: 'Imágenes', animacion: `Clips de ${p.duracionS} s`, mixto: `Imágenes y clips de ${p.duracionS} s` }[p.serie.formato]],
          ['Numeración', p.serie.numeracion ? 'Sí' : 'No'],
        ]
      : p.original
        ? [['Tu vídeo', `${p.original.name} (${Math.round(p.original.duracionS)} s)`]]
        : [['Duración pedida', `${p.duracionS} s`]]),
    ['Voz', p.original ? (p.subtitulos ? 'La tuya, con subtítulos' : 'La tuya') : p.voz ? (p.subtitulos ? 'Sí, con subtítulos' : 'Sí') : 'No'],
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
          {p.encargo && <p className="ct-diag"><strong>{p.original ? 'Indicaciones.' : 'Encargo.'}</strong> <span className="vd-brief">{p.encargo}</span></p>}
        </>
      }
    >
      <p className="vd-state" role="status" aria-label={`Estado: ${stateLabel(p)}`}><StateChip estado={p.estado} original={p.original} /></p>
      {error && <ErrorBox title="Se ha perdido la conexión con el estudio" error={error}><LinkButton onClick={() => refetch()}>Reintentar</LinkButton></ErrorBox>}
      {isActive(p) && (
        <>
          <h2 className="ct-form-title">{stateLabel(p)}…</h2>
          <Progress value={p.progreso} label={series ? 'Progreso de la serie' : 'Progreso del vídeo'} />
          {p.original && <p className="st-help">Pasos: transcribir, planificar los gráficos y renderizar.</p>}
          {p.estado === 'en_cola' && <p className="st-help">Empezará cuando termine el anterior.</p>}
          <p className="st-help">Suele tardar unos minutos. Puedes cerrar esta pestaña; no apagues el equipo ni pares Tixora Studio</p>
          <div className="st-actions">
            <LinkButton disabled={action.isPending} onClick={() => action.mutate('cancel')}>Cancelar la generación</LinkButton>
          </div>
        </>
      )}
      {p.estado === 'completado' && p.salidas.length > 0 && <Player project={p} />}
      {series && <SeriesView project={p} />}
      {(p.avisos ?? []).map((a) => (
        <p key={a} className="st-help" role="status">
          Aviso: {a}
        </p>
      ))}
      {p.original && ['revision', 'completado', 'error', 'cancelado'].includes(p.estado) && <TranscriptEditor key={p.estado} project={p} />}
      {!series && p.vista.length > 0 && <ScenePreviews project={p} />}
      {(p.estado === 'error' || p.estado === 'cancelado') && (
        <>
          {p.estado === 'error'
            ? <ErrorBox title="No se ha podido generar" error={p.error ?? 'Algo ha fallado. Vuelve a intentarlo'} />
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
      {['completado', 'error', 'cancelado'].includes(p.estado) && (
        <div className="st-actions"><ButtonLink href={`/crear?desde=${encodeURIComponent(p.id)}`}>Editar y volver a crear</ButtonLink></div>
      )}
      {p.libre && <FreeDesign project={p} />}
      {actionError && <ErrorBox title="No se ha podido hacer" error={actionError} />}
    </Page>
  );
}
