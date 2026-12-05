import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { LinkButton } from '../components/Button';
import { api, RequestError, type DesignSummary } from '../lib/api';
import { ErrorBox, Loading, Page } from '../components/Page';
import { Sample } from '../components/Sample';

const TYPES = { video: 'Vídeo', historia: 'Historias', carrusel: 'Carrusel' } as const;

function Card({ design }: { design: DesignSummary }) {
  const { folder, info, samples, errors } = design;
  const [index, setIndex] = useState(0);
  const sample = samples[index % (samples.length || 1)];

  if (!info) {
    return (
      <li className="ds-card">
        <div className="ct-submit-err ds-err">
          <p className="ct-submit-err-t">No se puede usar «{folder}»</p>
          <ul>
            {errors.map((error) => <li key={error} className="ct-submit-err-m">{error}</li>)}
          </ul>
        </div>
      </li>
    );
  }
  return (
    <li className="ds-card">
      {sample ? <Sample folder={folder} path={sample} alt={`Muestra de ${info.nombre}`} /> : <div className="ds-shot" />}
      {samples.length > 1 && (
        <LinkButton onClick={() => setIndex((i) => i + 1)} aria-label={`Siguiente muestra de ${info.nombre}`}>
          Muestra {(index % samples.length) + 1}/{samples.length} →
        </LinkButton>
      )}
      <h2 className="ds-name">{info.nombre}</h2>
      <p className="ds-chips">
        {info.tipos.map((type) => <span key={type} className="sc-chip font-label">[ {TYPES[type]} ]</span>)}
      </p>
      <p className="ds-meta font-label">{info.ancho}×{info.alto}</p>
      <p className="ds-colors" aria-hidden="true">
        {info.colores.map((color, i) => <span key={i} style={{ background: color }} />)}
      </p>
      <p className="ds-desc">{info.descripcion}</p>
      <p className="ds-uses">
        {info.video && <a className="ct-again ds-use" href={`/crear?diseno=${encodeURIComponent(folder)}`}>Crear un vídeo con este diseño →</a>}
        {(['historia', 'carrusel'] as const).filter((type) => info.series?.[type]).map((type) => (
          <a key={type} className="ct-again ds-use" href={`/crear?producto=${type}&diseno=${encodeURIComponent(folder)}`}>
            {type === 'historia' ? 'Crear historias' : 'Crear un carrusel'} con este diseño →
          </a>
        ))}
      </p>
    </li>
  );
}

export function DesignsPage() {
  const { data, error, refetch, isFetching } = useQuery({ queryKey: ['designs'], queryFn: api.designs });
  const noFolder = error instanceof RequestError && error.code === 'NO_DESIGNS_DIR';
  const invalid = data?.designs.filter((d) => !d.ok).length ?? 0;
  const count = data && `${data.designs.length === 1 ? '1 diseño' : `${data.designs.length} diseños`} en tu carpeta${invalid > 0 ? `, ${invalid} con errores` : ''}.`;

  return (
    <Page eyebrow="DISEÑOS" title="Tus estilos" lead={count}>
      <p className="pg-tools">
        <LinkButton onClick={() => refetch()} disabled={isFetching}>Volver a leer la carpeta</LinkButton>
      </p>
      {error && (
        <ErrorBox title={noFolder ? 'Falta la carpeta de diseños' : 'No se han podido cargar los diseños'} error={error}>
          <a href="/ajustes" className="ct-again">Ir a Ajustes</a>
        </ErrorBox>
      )}
      {!data && !error && <Loading />}
      {data && data.designs.length === 0 && (
        <p className="ct-diag">
          <strong>La carpeta está vacía.</strong> Descomprime en ella tus diseños (una carpeta por estilo, cada una con su
          diseno.json).
        </p>
      )}
      {data && (
        <ul className="ds-grid">
          {data.designs.map((design) => <Card key={design.folder} design={design} />)}
        </ul>
      )}
    </Page>
  );
}
