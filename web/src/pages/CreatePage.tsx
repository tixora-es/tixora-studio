import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button, ButtonLink, LinkButton } from '../components/Button';
import { ErrorBox, Loading, Page } from '../components/Page';
import { Sample } from '../components/Sample';
import { api, type DesignSummary } from '../lib/api';
import { go } from '../lib/nav';
import { useSetup } from '../lib/setup';
import { z } from '../lib/zod';

const MB = 1024 * 1024;
const LIMITS: Record<string, number> = {
  png: 10 * MB, jpg: 10 * MB, jpeg: 10 * MB, webp: 10 * MB, mp4: 200 * MB, webm: 200 * MB, txt: MB / 4, md: MB / 4, csv: MB / 4,
};
const MAX_FILES = 8;

function fileError(file: File): string | null {
  const max = LIMITS[file.name.split('.').pop()!.toLowerCase()];
  if (max === undefined) return `«${file.name}»: tipo no admitido.`;
  if (file.size > max) return `«${file.name}» supera ${max >= MB ? `${max / MB} MB` : `${max / 1024} KB`}.`;
  return null;
}

type Product = 'video' | 'historia' | 'carrusel';
const PRODUCTS: { id: Product; label: string }[] = [
  { id: 'video', label: 'Vídeo' },
  { id: 'historia', label: 'Historias' },
  { id: 'carrusel', label: 'Carrusel' },
];
const FORMATS = { animacion: 'Clips animados (MP4)', imagen: 'Imágenes (PNG)', mixto: 'Mezcla: decide la IA' } as const;
const FREE = '_libre';
const supports = (d: DesignSummary, product: Product) => Boolean(product === 'video' ? d.info?.video : d.info?.series?.[product]);

const schema = z.object({
  producto: z.enum(['video', 'historia', 'carrusel']),
  piezas: z.number(),
  formato: z.enum(['imagen', 'animacion', 'mixto']),
  clipS: z.number(),
  numeracion: z.boolean(),
  diseno: z.string().min(1, 'Elige un diseño.'),
  encargo: z.string().trim().min(5, 'Describe lo que quieres (al menos 5 caracteres).').max(4000, 'Máximo 4000 caracteres.'),
  // Los límites dependen del producto y del diseño: se comprueban al enviar.
  duracionS: z.number().or(z.nan()),
  conVoz: z.boolean(),
  vozId: z.string(),
  musica: z.boolean(),
  subtitulos: z.boolean(),
  transparente: z.boolean(),
});
type Values = z.infer<typeof schema>;

function CreateForm({ designs: all, elevenlabs, initial, initialProduct }: {
  designs: DesignSummary[]; elevenlabs: boolean; initial: string; initialProduct: Product;
}) {
  const start = all.find((d) => d.folder === initial)!.info!.series;
  const startOptions = initialProduct === 'video' ? undefined : start?.[initialProduct];
  const { register, handleSubmit, control, formState: { errors }, setError, setValue, getValues, clearErrors } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      producto: initialProduct, diseno: initial, encargo: '', duracionS: 20, conVoz: false, vozId: '', musica: true, subtitulos: true, transparente: false,
      piezas: startOptions?.min ?? 1, formato: startOptions?.formatos[0] ?? 'animacion', clipS: startOptions?.duracionS ?? 8,
      numeracion: startOptions?.numeracion ?? false,
    },
  });
  const [product, folder, conVoz, encargo, format, wantsAlpha] = useWatch({
    control, name: ['producto', 'diseno', 'conVoz', 'encargo', 'formato', 'transparente'],
  });
  const designs = all.filter((d) => supports(d, product));
  const design = designs.find((d) => d.folder === folder) ?? designs[0]!;
  const info = design.info!;
  const series = product === 'video' ? undefined : info.series![product]!;
  const formato = series && !series.formatos.includes(format) ? series.formatos[0]! : format;
  const clips = !series || formato !== 'imagen';
  const alpha = !series && info.video!.alfa === true && wantsAlpha;
  const minS = alpha ? 3 : (info.video?.minS ?? 8);
  const voiceAllowed = !alpha && (series ? series.voz && clips : info.video!.voz);
  const musicAllowed = !alpha && (series ? series.musica && clips : info.video!.musica);
  const withVoice = voiceAllowed && elevenlabs && conVoz;
  const voices = useQuery({ queryKey: ['voices'], queryFn: api.voices, enabled: withVoice });
  const [files, setFiles] = useState<File[]>([]);
  const [fileMessage, setFileMessage] = useState<string>();
  const [step, setStep] = useState('');

  /** Al cambiar de producto o diseño, los ajustes de serie vuelven a lo que pide el diseño. */
  function reset(nextProduct: Product, nextFolder: string) {
    const fits = all.filter((d) => supports(d, nextProduct));
    const target = fits.find((d) => d.folder === nextFolder) ?? fits[0]!;
    setValue('diseno', target.folder);
    clearErrors(['piezas', 'clipS', 'duracionS']);
    const options = nextProduct === 'video' ? undefined : target.info!.series![nextProduct];
    if (!options) return;
    setValue('piezas', options.min);
    setValue('formato', options.formatos[0]!);
    setValue('clipS', options.duracionS);
    setValue('numeracion', options.numeracion);
  }

  const create = useMutation({
    mutationFn: async (v: Values) => {
      setStep('Preparando…');
      const common = {
        diseno: design.folder,
        encargo: v.encargo,
        voz: withVoice ? { id: v.vozId } : null,
        musica: musicAllowed && v.musica,
        subtitulos: withVoice && v.subtitulos,
      };
      const { id } = await api.createProject(
        v.producto === 'video'
          ? { ...common, duracionS: v.duracionS, ...(alpha ? { transparente: true } : {}) }
          : {
              ...common,
              producto: v.producto,
              piezas: v.piezas,
              formato,
              numeracion: v.numeracion,
              duracionS: clips ? v.clipS : series!.duracionS,
            },
      );
      try {
        for (const [i, file] of files.entries()) {
          setStep(`Subiendo adjunto ${i + 1} de ${files.length}…`);
          await api.attach(id, file);
        }
        await api.generate(id);
      } catch (error) {
        // No dejar un borrador a medias: el formulario conserva todo para volver a intentarlo.
        await api.removeDraft(id).catch(() => {});
        throw error;
      }
      return id;
    },
    onSuccess: (id) => go(`/videos/${id}`),
  });

  function addFiles(list: FileList | null) {
    const next = [...files];
    let message: string | undefined;
    for (const file of Array.from(list ?? [])) {
      const problem = fileError(file);
      if (problem) message = problem;
      else if (next.length >= MAX_FILES) message = `Como máximo ${MAX_FILES} adjuntos.`;
      else next.push(file);
    }
    setFiles(next);
    setFileMessage(message);
  }

  const submit = handleSubmit((values) => {
    const outside = (n: number, min: number, max: number) => !Number.isInteger(n) || n < min || n > max;
    if (!series && outside(values.duracionS, minS, 60)) {
      setError('duracionS', { message: `Entre ${minS} y 60 segundos, sin decimales.` });
      return;
    }
    if (series && outside(values.piezas, series.min, series.max)) {
      setError('piezas', { message: `Entre ${series.min} y ${series.max} piezas.` });
      return;
    }
    if (series && clips && outside(values.clipS, 3, 60)) {
      setError('clipS', { message: 'Entre 3 y 60 segundos, sin decimales.' });
      return;
    }
    if (withVoice && !voices.data?.voices.some((v) => v.id === getValues('vozId'))) {
      setError('vozId', { message: 'Elige una voz.' });
      return;
    }
    create.mutate(values);
  });
  const busy = create.isPending || create.isSuccess;
  const described = (name: keyof Values) =>
    errors[name] ? { 'aria-invalid': true, 'aria-describedby': `f-${name}-err` } : {};
  const fieldError = (name: keyof Values) =>
    errors[name] && <p id={`f-${name}-err`} role="alert" className="ct-err">{errors[name]?.message}</p>;

  return (
    <Page
      eyebrow="CREAR"
      title={<>Nueva<br />creación</>}
      lead="Cuenta lo que quieres. El estudio escribe el guion y lo monta con tu estilo."
      aside={
        <figure className="cr-preview">
          {design.samples[0]
            ? <Sample folder={design.folder} path={design.samples[0]} alt={`Muestra de ${info.nombre}`} />
            : <div className="ds-shot">{design.folder === FREE && <span className="font-label ds-meta">[ LA IA DECIDE ]</span>}</div>}
          <figcaption>
            <span className="cr-name">{info.nombre}</span>
            <span className="ds-meta font-label">{series ? series.ancho : info.ancho}×{series ? series.alto : info.alto}</span>
            <a className="ct-again" href="/disenos">{design.folder === FREE ? 'Crear un diseño propio' : 'Ver todos los diseños'}</a>
          </figcaption>
        </figure>
      }
    >
      <h2 className="ct-form-title">Tu encargo</h2>
      <form className="ct-form" noValidate onSubmit={submit}>
        <fieldset className="cr-set" disabled={busy}>
          <div className="ct-fields">
            <div className="ct-fg ct-full" role="radiogroup" aria-label="Qué quieres crear">
              <span className="ct-label font-label">Qué quieres crear</span>
              <div className="se-products">
                {PRODUCTS.map(({ id, label }) => (
                  <label key={id} className="se-product font-label">
                    <input
                      type="radio" value={id} disabled={!all.some((d) => supports(d, id))}
                      {...register('producto', { onChange: () => reset(id, getValues('diseno')) })}
                    />
                    <span>[ {label} ]</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="ct-fg ct-full">
              <label htmlFor="f-diseno" className="ct-label font-label">Diseño</label>
              <select id="f-diseno" className="ct-field ct-select" {...register('diseno', { onChange: (e) => reset(product, e.target.value) })}>
                {designs.map((d) => <option key={d.folder} value={d.folder}>{d.folder === FREE ? 'Diseño libre: la IA decide el estilo' : d.info!.nombre}</option>)}
              </select>
              {design.folder === FREE && (
                <p className="cr-note">La IA propone colores, tipografía y composición según tu encargo. Al terminar podrás guardarlo como diseño.</p>
              )}
            </div>
            <div className="ct-fg ct-full">
              <label htmlFor="f-encargo" className="ct-label font-label">Qué quieres contar*</label>
              <textarea
                id="f-encargo" className="ct-field ct-textarea" rows={6} maxLength={4000}
                placeholder="Tema, público, datos que deben salir, llamada a la acción…"
                {...described('encargo')} {...register('encargo')}
              />
              {fieldError('encargo')}
              <p className="cr-count font-label">{encargo.length}/4000</p>
            </div>
            {series ? (
              <div className="ct-fg">
                <label htmlFor="f-piezas" className="ct-label font-label">Número de piezas</label>
                <input
                  id="f-piezas" type="number" min={series.min} max={series.max} className="ct-field"
                  {...described('piezas')} {...register('piezas', { valueAsNumber: true })}
                />
                {fieldError('piezas')}
                <p className="cr-note">{series.min === series.max ? `${series.min}` : `De ${series.min} a ${series.max}`} con este diseño.</p>
                <label htmlFor="f-formato" className="ct-label font-label se-gap">Tipo de pieza</label>
                <select id="f-formato" className="ct-field ct-select" {...register('formato')}>
                  {series.formatos.map((f) => <option key={f} value={f}>{FORMATS[f]}</option>)}
                </select>
                {clips && (
                  <>
                    <label htmlFor="f-clipS" className="ct-label font-label se-gap">Segundos por clip</label>
                    <input
                      id="f-clipS" type="number" min={3} max={60} className="ct-field"
                      {...described('clipS')} {...register('clipS', { valueAsNumber: true })}
                    />
                    {fieldError('clipS')}
                    {withVoice && <p className="cr-note">Con voz, la duración la marca la locución.</p>}
                  </>
                )}
                <label className="cr-check se-gap"><input type="checkbox" {...register('numeracion')} />Numerar las piezas</label>
              </div>
            ) : (
            <div className="ct-fg">
              <label htmlFor="f-duracionS" className="ct-label font-label">Duración (segundos)</label>
              <input
                id="f-duracionS" type="number" min={minS} max={60} className="ct-field"
                {...described('duracionS')} {...register('duracionS', { valueAsNumber: true })}
              />
              {fieldError('duracionS')}
              {withVoice && <p className="cr-note">Con voz, la duración final la marca la locución.</p>}
              {info.video!.alfa && (
                <>
                  <label className="cr-check se-gap"><input type="checkbox" {...register('transparente')} />Fondo transparente</label>
                  {alpha && <p className="cr-note">Un bucle sin sonido en MOV (ProRes 4444) y WebM, ambos con canal alfa. Desde {minS} s.</p>}
                </>
              )}
              {!alpha && info.video!.fondo && (
                <p className="cr-note">
                  {info.video!.fondo.presente
                    ? 'Se usará el vídeo de fondo de la carpeta del diseño.'
                    : `Vídeo de fondo opcional: copia el tuyo en la carpeta del diseño como «${info.video!.fondo.fichero}». Sin él, el fondo es de color liso.`}
                </p>
              )}
            </div>
            )}
            <div className="ct-fg cr-checks">
              <span className="ct-label font-label">Sonido</span>
              {voiceAllowed
                ? <label className="cr-check"><input type="checkbox" disabled={!elevenlabs} {...register('conVoz')} />Con voz</label>
                : <p className="cr-note">{series ? (product === 'carrusel' ? 'Los carruseles no llevan audio.' : 'Las imágenes no llevan audio.') : alpha ? 'La salida transparente no lleva audio.' : 'Este diseño no admite voz.'}</p>}
              {voiceAllowed && !elevenlabs && (
                <p className="cr-note">Falta la clave de ElevenLabs. <a className="ct-again" href="/ajustes">Ponerla</a></p>
              )}
              {withVoice && <label className="cr-check"><input type="checkbox" {...register('subtitulos')} />Subtítulos</label>}
              {musicAllowed
                ? <label className="cr-check"><input type="checkbox" {...register('musica')} />Música del diseño</label>
                : !alpha && (!series || voiceAllowed) && <p className="cr-note">Este diseño no lleva música.</p>}
            </div>
            {withVoice && (
              <div className="ct-fg ct-full">
                <label htmlFor="f-vozId" className="ct-label font-label">Voz de tu cuenta*</label>
                <select id="f-vozId" className="ct-field ct-select" {...described('vozId')} {...register('vozId')}>
                  <option value="">{voices.isFetching ? 'Cargando voces…' : 'Elige una voz'}</option>
                  {voices.data?.voices.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                </select>
                {fieldError('vozId')}
                {voices.error && (
                  <ErrorBox title="No se han podido cargar las voces" error={voices.error}>
                    <LinkButton onClick={() => voices.refetch()}>Reintentar</LinkButton>
                  </ErrorBox>
                )}
                {voices.data?.voices.length === 0 && <p className="cr-note">Tu cuenta de ElevenLabs no tiene voces.</p>}
              </div>
            )}
            <div className="ct-fg ct-full">
              <span className="ct-label font-label">Adjuntos (opcional)</span>
              <label className="cr-drop">
                <input
                  type="file" multiple className="cr-file" aria-label="Añadir adjuntos"
                  accept={Object.keys(LIMITS).map((e) => `.${e}`).join(',')}
                  onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}
                />
                <span className="cr-drop-t">Añadir ficheros</span>
                <span className="cr-note">Imágenes, vídeos (mp4, webm) o textos (txt, md, csv). Máximo {MAX_FILES}.</span>
              </label>
              {fileMessage && <p role="alert" className="ct-err">{fileMessage}</p>}
              {files.length > 0 && (
                <ul className="ct-table">
                  {files.map((file, i) => (
                    <li key={`${i}-${file.name}`} className="ct-row">
                      <span className="cr-fname">{file.name}</span>
                      <LinkButton aria-label={`Quitar ${file.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>Quitar</LinkButton>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </fieldset>
        {create.error && <ErrorBox title="No se ha podido empezar" error={create.error} />}
        <div className="ct-bottom">
          <Button type="submit" disabled={busy}>{busy ? 'Enviando…' : series ? 'Generar serie' : 'Generar vídeo'}</Button>
          <div className="ct-notes">
            <p className="ct-resp" role="status">{busy ? step : 'Generar gasta créditos de tus cuentas'}</p>
            <p className="ct-priv">El encargo, las imágenes y los textos se envían a OpenAI{withVoice ? ' y la narración a ElevenLabs' : ''}.</p>
          </div>
        </div>
      </form>
    </Page>
  );
}

export function CreatePage() {
  const setup = useSetup();
  if (setup.loading || !setup.canCreate) {
    return (
      <Page eyebrow="CREAR" title="Nueva creación">
        {setup.error && <ErrorBox title="No se ha podido comprobar el estudio" error={setup.error} />}
        {setup.loading && !setup.error && <Loading />}
        {!setup.loading && (
          <>
            <ErrorBox
              title="Todavía no puedes generar"
              error={`Falta ${[
                !setup.openai && 'la clave de OpenAI',
                !setup.folderOk && 'la carpeta de diseños',
              ].filter(Boolean).join(' y ')}.`}
            />
            <div className="st-actions"><ButtonLink href="/">Ver los pasos</ButtonLink></div>
          </>
        )}
      </Page>
    );
  }
  const params = new URLSearchParams(window.location.search);
  // El diseño libre va primero en la lista, pero por defecto se propone uno propio si lo hay.
  const designs = [setup.libre!, ...setup.usable];
  const wanted = designs.find((d) => d.folder === params.get('diseno'));
  const asked = PRODUCTS.find((p) => p.id === params.get('producto'))?.id;
  const fallback = PRODUCTS.find((p) => designs.some((d) => supports(d, p.id)))!.id;
  const own = wanted && PRODUCTS.find((p) => supports(wanted, p.id))?.id;
  const product = asked && designs.some((d) => supports(d, asked)) ? asked : (own ?? fallback);
  const initial = wanted && supports(wanted, product) ? wanted : (setup.usable.find((d) => supports(d, product)) ?? setup.libre!);
  return <CreateForm designs={designs} elevenlabs={setup.elevenlabs} initial={initial.folder} initialProduct={product} />;
}
