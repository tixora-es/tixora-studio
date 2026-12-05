import { useQuery } from '@tanstack/react-query';
import { ButtonLink, LinkButton } from '../components/Button';
import { ErrorBox, Loading, Page } from '../components/Page';
import { Progress, StateChip } from '../components/ProjectStatus';
import { api, RequestError } from '../lib/api';
import { formatDate, isActive, projectTitle } from '../lib/projects';

export function VideosPage() {
  const { data, error, refetch } = useQuery({
    queryKey: ['projects'],
    queryFn: api.projects,
    refetchInterval: (query) => (query.state.data?.projects.some(isActive) ? 1500 : false),
  });
  const noFolder = error instanceof RequestError && error.code === 'NO_DESIGNS_DIR';

  return (
    <Page eyebrow="VÍDEOS" title="Tus vídeos" lead="Se generan de uno en uno y se guardan en tu carpeta.">
      <div className="st-actions pg-tools"><ButtonLink href="/crear">Nuevo vídeo</ButtonLink></div>
      {error && (
        <ErrorBox title={noFolder ? 'Falta la carpeta de diseños' : 'No se han podido cargar los vídeos'} error={error}>
          {noFolder
            ? <a href="/" className="ct-again">Ver los pasos</a>
            : <LinkButton onClick={() => refetch()}>Reintentar</LinkButton>}
        </ErrorBox>
      )}
      {!data && !error && <Loading />}
      {data?.projects.length === 0 && <p className="ct-diag"><strong>Aún no hay vídeos.</strong> El primero aparecerá aquí.</p>}
      {data && data.projects.length > 0 && (
        <ul className="ct-table hs">
          {data.projects.map((p) => (
            <li key={p.id}>
              <a className="ct-row hs-row" href={`/videos/${p.id}`}>
                <span className="hs-main">
                  <span className="hs-title">{projectTitle(p)}</span>
                  <span className="ds-meta font-label">{formatDate(p.creado)} · {p.diseno}</span>
                </span>
                <span className="hs-side">
                  <StateChip estado={p.estado} />
                  <span className="hs-open" aria-hidden="true">→</span>
                </span>
                {isActive(p) && <Progress value={p.progreso} label={`Progreso de ${projectTitle(p)}`} />}
              </a>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
