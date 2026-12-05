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

const schema = z.object({
  diseno: z.string().min(1, 'Elige un diseño.'),
  encargo: z.string().trim().min(5, 'Describe el vídeo (al menos 5 caracteres).').max(4000, 'Máximo 4000 caracteres.'),
  duracionS: z.number({ error: 'Escribe los segundos.' }).int('Segundos enteros.').min(8, 'Mínimo 8 segundos.').max(60, 'Máximo 60 segundos.'),
  conVoz: z.boolean(),
  vozId: z.string(),
  musica: z.boolean(),
  subtitulos: z.boolean(),
});
type Values = z.infer<typeof schema>;

function CreateForm({ designs, elevenlabs, initial }: { designs: DesignSummary[]; elevenlabs: boolean; initial: string }) {
  const { register, handleSubmit, control, formState: { errors }, setError } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { diseno: initial, encargo: '', duracionS: 20, conVoz: false, vozId: '', musica: true, subtitulos: true },
  });
  const [folder, conVoz, encargo] = useWatch({ control, name: ['diseno', 'conVoz', 'encargo'] });
  const design = designs.find((d) => d.folder === folder) ?? designs[0]!;
  const info = design.info!;
  const voiceAllowed = info.video!.voz;
  const withVoice = voiceAllowed && elevenlabs && conVoz;
  const voices = useQuery({ queryKey: ['voices'], queryFn: api.voices, enabled: withVoice });
  const [files, setFiles] = useState<File[]>([]);
  const [fileMessage, setFileMessage] = useState<string>();
  const [step, setStep] = useState('');

  const create = useMutation({
    mutationFn: async (v: Values) => {
      setStep('Preparando…');
      const { id } = await api.createProject({
        diseno: design.folder,
        encargo: v.encargo,
        duracionS: v.duracionS,
        voz: withVoice ? { id: v.vozId } : null,
        musica: info.video!.musica && v.musica,
        subtitulos: withVoice && v.subtitulos,
      });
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
    if (withVoice && !voices.data?.voices.some((v) => v.id === values.vozId)) {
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
      title={<>Nuevo<br />vídeo</>}
      lead="Cuenta lo que quieres. El estudio escribe el guion y lo monta con tu estilo."
      aside={
        <figure className="cr-preview">
          {design.samples[0]
            ? <Sample folder={design.folder} path={design.samples[0]} alt={`Muestra de ${info.nombre}`} />
            : <div className="ds-shot" />}
          <figcaption>
            <span className="cr-name">{info.nombre}</span>
            <span className="ds-meta font-label">{info.ancho}×{info.alto}</span>
            <a className="ct-again" href="/disenos">Ver todos los diseños</a>
          </figcaption>
        </figure>
      }
    >
      <h2 className="ct-form-title">Tu encargo</h2>
      <form className="ct-form" noValidate onSubmit={submit}>
        <fieldset className="cr-set" disabled={busy}>
          <div className="ct-fields">
            <div className="ct-fg ct-full">
              <label htmlFor="f-diseno" className="ct-label font-label">Diseño</label>
              <select id="f-diseno" className="ct-field ct-select" {...register('diseno')}>
                {designs.map((d) => <option key={d.folder} value={d.folder}>{d.info!.nombre}</option>)}
              </select>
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
            <div className="ct-fg">
              <label htmlFor="f-duracionS" className="ct-label font-label">Duración (segundos)</label>
              <input
                id="f-duracionS" type="number" min={8} max={60} className="ct-field"
                {...described('duracionS')} {...register('duracionS', { valueAsNumber: true })}
              />
              {fieldError('duracionS')}
              {withVoice && <p className="cr-note">Con voz, la duración final la marca la locución.</p>}
            </div>
            <div className="ct-fg cr-checks">
              <span className="ct-label font-label">Sonido</span>
              {voiceAllowed
                ? <label className="cr-check"><input type="checkbox" disabled={!elevenlabs} {...register('conVoz')} />Con voz</label>
                : <p className="cr-note">Este diseño no admite voz.</p>}
              {voiceAllowed && !elevenlabs && (
                <p className="cr-note">Falta la clave de ElevenLabs. <a className="ct-again" href="/ajustes">Ponerla</a></p>
              )}
              {withVoice && <label className="cr-check"><input type="checkbox" {...register('subtitulos')} />Subtítulos</label>}
              {info.video!.musica
                ? <label className="cr-check"><input type="checkbox" {...register('musica')} />Música del diseño</label>
                : <p className="cr-note">Este diseño no lleva música.</p>}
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
        {create.error && <ErrorBox title="No se ha podido empezar el vídeo" error={create.error} />}
        <div className="ct-bottom">
          <Button type="submit" disabled={busy}>{busy ? 'Enviando…' : 'Generar vídeo'}</Button>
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
      <Page eyebrow="CREAR" title="Nuevo vídeo">
        {setup.error && <ErrorBox title="No se ha podido comprobar el estudio" error={setup.error} />}
        {setup.loading && !setup.error && <Loading />}
        {!setup.loading && (
          <>
            <ErrorBox
              title="Todavía no puedes generar"
              error={`Falta ${[
                !setup.openai && 'la clave de OpenAI',
                !setup.folderOk && 'la carpeta de diseños',
                setup.folderOk && setup.videoDesigns.length === 0 && 'un diseño de vídeo en la carpeta',
              ].filter(Boolean).join(' y ')}.`}
            />
            <div className="st-actions"><ButtonLink href="/">Ver los pasos</ButtonLink></div>
          </>
        )}
      </Page>
    );
  }
  const wanted = new URLSearchParams(window.location.search).get('diseno');
  const initial = setup.videoDesigns.find((d) => d.folder === wanted) ?? setup.videoDesigns[0]!;
  return <CreateForm designs={setup.videoDesigns} elevenlabs={setup.elevenlabs} initial={initial.folder} />;
}
