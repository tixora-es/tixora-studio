import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { LinkButton } from '../components/Button';
import { api, RequestError, type DesignSummary } from '../lib/api';
import { reveal, revealReduced, stagger } from '../lib/motion';

const TYPES = { video: 'Vídeo', historia: 'Historias', carrusel: 'Carrusel' } as const;

function Sample({ folder, path, alt }: { folder: string; path: string; alt: string }) {
  // gcTime 0 + sin staleTime: si cambia el fichero, se vuelve a leer.
  const { data } = useQuery({ queryKey: ['design-image', folder, path], queryFn: () => api.designImage(folder, path), gcTime: 0 });
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!data) return;
    const next = URL.createObjectURL(data);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [data]);
  return <div className="ds-shot">{url && <img src={url} alt={alt} />}</div>;
}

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
    </li>
  );
}

export function DesignsPage() {
  const { data, error, refetch, isFetching } = useQuery({ queryKey: ['designs'], queryFn: api.designs });
  const item = useReducedMotion() ? revealReduced : reveal;
  const noFolder = error instanceof RequestError && error.code === 'NO_DESIGNS_DIR';
  const invalid = data?.designs.filter((d) => !d.ok).length ?? 0;

  return (
    <section className="ct" aria-labelledby="designs-title">
      <motion.div variants={stagger(0.1)} initial="hidden" animate="show">
        <motion.p variants={item} className="ct-eyebrow font-label">[ DISEÑOS ]</motion.p>
        <motion.div variants={item} className="ds-head">
          <h1 id="designs-title" className="ct-title">
            Tus estilos
            <img src="/corner-cian.svg" alt="" aria-hidden="true" className="ct-corner" width={21} height={21} />
          </h1>
          {data && (
            <p className="ct-lead">
              {data.designs.length === 1 ? '1 diseño' : `${data.designs.length} diseños`} en tu carpeta
              {invalid > 0 && `, ${invalid} con errores`}.
            </p>
          )}
          <LinkButton onClick={() => refetch()} disabled={isFetching}>Volver a leer la carpeta</LinkButton>
        </motion.div>
        {error && (
          <div role="alert" className="ct-submit-err">
            <p className="ct-submit-err-t">{noFolder ? 'Falta la carpeta de diseños' : 'No se han podido cargar los diseños'}</p>
            <p className="ct-submit-err-m">{error.message}</p>
            <a href="/ajustes" className="ct-again">Ir a Ajustes</a>
          </div>
        )}
        {!data && !error && <p role="status" className="ct-lead">Cargando…</p>}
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
      </motion.div>
    </section>
  );
}
