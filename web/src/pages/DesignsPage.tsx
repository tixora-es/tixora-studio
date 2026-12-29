import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ButtonLink, LinkButton } from '../components/Button';
import { api, RequestError, type DesignSummary } from '../lib/api';
import { ErrorBox, Loading, Page } from '../components/Page';
import { NestedDesigns } from '../components/NestedDesigns';
import { Sample } from '../components/Sample';

const TYPES = { video: 'Vídeo', historia: 'Historias', carrusel: 'Carrusel' } as const;

/** Duplicar, editar y borrar (con confirmación) de un diseño de la carpeta. */
function Actions({ design }: { design: DesignSummary }) {
  const { folder, info } = design;
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['designs'] });
  const duplicate = useMutation({ mutationFn: () => api.duplicateDesign(folder), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => api.deleteDesign(folder), onSuccess: refresh });
  const name = info?.nombre ?? folder;
  return (
    <>
      <p className="ds-actions">
        {info && <a className="ct-again" href={`/disenos/editar?d=${encodeURIComponent(folder)}`} aria-label={`Editar ${name}`}>Editar</a>}
        {info && <LinkButton disabled={duplicate.isPending} aria-label={`Duplicar ${name}`} onClick={() => duplicate.mutate()}>{duplicate.isPending ? 'Duplicando…' : 'Duplicar'}</LinkButton>}
        <LinkButton aria-label={`Borrar ${name}`} aria-expanded={confirming} onClick={() => setConfirming(true)}>Borrar</LinkButton>
      </p>
      {confirming && (
        <div className="ed-confirm" role="alertdialog" aria-label={`Borrar ${name}`}>
          <p>¿Borrar «{name}»? Se elimina su carpeta entera y no se puede deshacer. Los proyectos ya creados no cambian.</p>
          <div className="st-actions">
            <LinkButton disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending ? 'Borrando…' : 'Sí, borrar'}</LinkButton>
            <LinkButton onClick={() => setConfirming(false)}>Cancelar</LinkButton>
          </div>
        </div>
      )}
      {(duplicate.error ?? remove.error) && <ErrorBox title="No se ha podido hacer" error={duplicate.error ?? remove.error} />}
    </>
  );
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
        <Actions design={design} />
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
      <Actions design={design} />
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
      <div className="st-actions pg-tools">
        <ButtonLink href="/disenos/nuevo">Nuevo diseño</ButtonLink>
        <LinkButton onClick={() => refetch()} disabled={isFetching}>Volver a leer la carpeta</LinkButton>
      </div>
      <NestedDesigns />
      <section className="ds-free" aria-label="Diseño libre">
        <h2>Diseño libre</h2>
        <p className="st-help">
          Sin elegir estilo: al crear, la IA propone colores, tipografía y composición según tu encargo, y puedes guardar el resultado
          como diseño. Elige «Diseño libre» en <a className="ct-again" href="/crear?diseno=_libre">Crear</a>.
        </p>
      </section>
      {error && (
        <ErrorBox title={noFolder ? 'Falta la carpeta de diseños' : 'No se han podido cargar los diseños'} error={error}>
          <a href="/ajustes" className="ct-again">Ir a Ajustes</a>
        </ErrorBox>
      )}
      {!data && !error && <Loading />}
      {data && data.designs.length === 0 && (
        <p className="ct-diag">
          <strong>Todavía no tienes diseños.</strong> Crea uno con «Nuevo diseño», descomprime en la carpeta los que ya tengas
          (una carpeta por estilo, cada una con su diseno.json) o crea sin diseño con el diseño libre.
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
