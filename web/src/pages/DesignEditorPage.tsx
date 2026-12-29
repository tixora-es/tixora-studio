import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { contrast } from '../../../server/src/contrast';
import { Button, LinkButton } from '../components/Button';
import { ErrorBox, Loading, Page } from '../components/Page';
import { StylePreview } from '../components/StylePreview';
import { api, type Draft } from '../lib/api';
import {
  BUTTONS, COLOR_FIELDS, FORMATS, INCLUDED_FONTS, LOGO_MODES, LOGO_POSITIONS, PRODUCT_TYPES, RADII, TRANSITIONS,
} from '../lib/design-options';
import { useFileUrl, useUploadedFonts, type FileRef } from '../lib/design-files';
import { go } from '../lib/nav';
import { useObjectUrl } from '../lib/object-url';
import { z } from '../lib/zod';

const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Usa un color #rrggbb.');
const schema = z.object({
  nombre: z.string().trim().min(1, 'Pon un nombre.').max(100, 'Máximo 100 caracteres.'),
  descripcion: z.string().max(600, 'Máximo 600 caracteres.'),
  formato: z.enum(keys(FORMATS)),
  tipos: z.array(z.enum(keys(PRODUCT_TYPES))).min(1, 'Elige al menos un tipo de producto.'),
  colores: z.object({ fondo: hex, secundario: hex, acento: hex, acento2: hex, texto: hex }),
  titulos: z.string().min(1),
  texto: z.string().min(1),
  radio: z.enum(keys(RADII)),
  boton: z.enum(keys(BUTTONS)),
  corchetes: z.boolean(),
  esquinasL: z.boolean(),
  transicion: z.enum(keys(TRANSITIONS)),
  logoNombre: z.string().max(40, 'Máximo 40 caracteres.'),
  logoModo: z.enum(keys(LOGO_MODES)),
  logoPosicion: z.enum(keys(LOGO_POSITIONS)),
});
type Values = z.infer<typeof schema>;

interface UploadedFont { familia: string; peso: number; ref: FileRef }
const WEIGHTS = [300, 400, 500, 600, 700, 800];

const toValues = (d: Draft): Values => ({
  nombre: d.nombre, descripcion: d.descripcion, formato: d.formato, tipos: d.tipos, colores: d.colores,
  titulos: d.tipografias.titulos, texto: d.tipografias.texto, radio: d.estilo.radio, boton: d.estilo.boton,
  corchetes: d.estilo.corchetes, esquinasL: d.estilo.esquinasL, transicion: d.estilo.transicion,
  logoNombre: d.logo.nombre, logoModo: d.logo.modo, logoPosicion: d.logo.posicion,
});

const familyFromFile = (name: string) =>
  name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 60) || 'Mi tipografía';

/** Un borrador con lo que ya está en la carpeta del diseño; lo pendiente de subir se resuelve después. */
function buildDraft(v: Values, refs: { fonts: UploadedFont[]; claro: FileRef; oscuro: FileRef; musica: FileRef }, pending: 'skip' | 'keep'): Draft {
  const saved = (ref: FileRef) => (typeof ref === 'string' ? ref : null);
  const fonts = refs.fonts.filter((f) => typeof f.ref === 'string');
  const known = new Set<string>([...INCLUDED_FONTS, ...fonts.map((f) => f.familia)]);
  // Mientras una tipografía subida no esté en la carpeta, se usa una incluida (después se ajusta).
  const pick = (family: string) => (pending === 'skip' && !known.has(family) ? 'Figtree' : family);
  const tipografias = { titulos: pick(v.titulos), texto: pick(v.texto) };
  const included = [...new Set([tipografias.titulos, tipografias.texto])].filter((f) => (INCLUDED_FONTS as readonly string[]).includes(f));
  return {
    nombre: v.nombre.trim(),
    descripcion: v.descripcion.trim(),
    formato: v.formato,
    tipos: v.tipos,
    colores: v.colores,
    tipografias,
    incluidas: included as Draft['incluidas'],
    fuentes: fonts.map((f) => ({ familia: f.familia, peso: f.peso, src: f.ref as string })),
    estilo: { radio: v.radio, boton: v.boton, corchetes: v.corchetes, esquinasL: v.esquinasL, transicion: v.transicion },
    logo: { nombre: v.logoNombre.trim(), claro: saved(refs.claro), oscuro: saved(refs.oscuro), modo: v.logoModo, posicion: v.logoPosicion },
    musica: saved(refs.musica),
  };
}

function FileRow({ label, value, accept, onPick, onClear, note }: {
  label: string; value: FileRef; accept: string; onPick: (file: File) => void; onClear: () => void; note?: string;
}) {
  const name = value instanceof File ? `${value.name} (se sube al guardar)` : value ? value.split('/').pop() : null;
  return (
    <div className="ct-fg">
      <span className="ct-label font-label">{label}</span>
      {name ? (
        <div className="ed-row">
          <span>{name}</span>
          <LinkButton aria-label={`Quitar ${label.toLowerCase()}`} onClick={onClear}>Quitar</LinkButton>
        </div>
      ) : (
        <label className="cr-drop">
          <input type="file" className="cr-file" accept={accept} aria-label={`Elegir ${label.toLowerCase()}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} />
          <span className="cr-drop-t">Elegir fichero</span>
          {note && <span className="cr-note">{note}</span>}
        </label>
      )}
    </div>
  );
}

function RealPreview({ draft, folder }: { draft: Draft; folder?: string }) {
  const [scene, setScene] = useState<'portada' | 'cierre'>('portada');
  const render = useMutation({ mutationFn: (s: 'portada' | 'cierre') => api.previewDesign(draft, s, folder) });
  const url = useObjectUrl(render.data);
  return (
    <fieldset className="ed-section">
      <legend className="ed-legend">Vista previa real</legend>
      <p className="st-help">La dibuja el motor de vídeo con tu diseño. Tarda unos segundos. No incluye ficheros que aún no hayas subido.</p>
      <div className="ed-tabs" role="group" aria-label="Qué escena ver">
        {(['portada', 'cierre'] as const).map((s) => (
          <button key={s} type="button" className="se-product font-label" aria-pressed={scene === s} onClick={() => setScene(s)}>
            <span style={scene === s ? { background: '#b1eaf2', color: '#000' } : undefined}>[ {s === 'portada' ? 'Portada' : 'Cierre'} ]</span>
          </button>
        ))}
      </div>
      <div className="st-actions">
        <Button disabled={render.isPending} onClick={() => render.mutate(scene)}>{render.isPending ? 'Dibujando…' : 'Ver con el motor'}</Button>
      </div>
      {render.error && <ErrorBox title="No se ha podido dibujar" error={render.error} />}
      {url && <div className="ed-real"><img src={url} alt={`Vista previa real: ${scene}`} /></div>}
    </fieldset>
  );
}

function EditorForm({ initial, folder: initialFolder, isNew }: { initial: Draft; folder?: string; isNew: boolean }) {
  const queryClient = useQueryClient();
  const [folder, setFolder] = useState(initialFolder);
  const [fonts, setFonts] = useState<UploadedFont[]>(initial.fuentes.map((f) => ({ ...f, ref: f.src })));
  const [claro, setClaro] = useState<FileRef>(initial.logo.claro);
  const [oscuro, setOscuro] = useState<FileRef>(initial.logo.oscuro);
  const [musica, setMusica] = useState<FileRef>(initial.musica);
  const [description, setDescription] = useState('');
  const { register, handleSubmit, control, reset, getValues, setValue, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema), defaultValues: toValues(initial),
  });
  const values = useWatch({ control }) as Values;
  /** Quien elige un logo quiere verlo: deja de estar en «No mostrar». */
  const pickLogo = (set: (file: File) => void) => (file: File) => {
    set(file);
    if (getValues('logoModo') === 'nunca') setValue('logoModo', 'inicio_final');
  };
  const refs = { fonts, claro, oscuro, musica };
  useUploadedFonts(folder, fonts);
  const logoUrl = useFileUrl(folder, claro ?? oscuro);
  const preview = buildDraft({ ...getValues(), ...values }, refs, 'keep');
  const families = [...INCLUDED_FONTS, ...new Set(fonts.map((f) => f.familia).filter((f) => !(INCLUDED_FONTS as readonly string[]).includes(f)))];
  const ratio = contrast(values.colores?.texto ?? '#000000', values.colores?.fondo ?? '#ffffff');

  const suggest = useMutation({
    mutationFn: () => api.suggestDesign(description),
    onSuccess: ({ draft }) => {
      const current = getValues();
      reset({ ...toValues(draft), tipos: current.tipos, logoNombre: current.logoNombre, logoModo: current.logoModo, logoPosicion: current.logoPosicion });
    },
  });

  const save = useMutation({
    mutationFn: async (v: Values) => {
      let target = folder;
      const hasPending = [claro, oscuro, musica, ...fonts.map((f) => f.ref)].some((r) => r instanceof File);
      if (!target) {
        const created = await api.createDesign(buildDraft(v, refs, 'skip'));
        target = created.folder;
        setFolder(target);
        if (!hasPending) return target;
      }
      const upload = async (ref: FileRef, kind: 'fuente' | 'logo' | 'musica'): Promise<FileRef> =>
        ref instanceof File ? (await api.uploadDesignFile(target!, kind, ref)).path : ref;
      const done = {
        fonts: await Promise.all(fonts.map(async (f) => ({ ...f, ref: await upload(f.ref, 'fuente') }))),
        claro: await upload(claro, 'logo'),
        oscuro: await upload(oscuro, 'logo'),
        musica: await upload(musica, 'musica'),
      };
      await api.updateDesign(target, buildDraft(v, done, 'keep'));
      return target;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['designs'] });
      go('/disenos');
    },
  });

  const described = (name: string) => (errors[name as keyof Values] ? { 'aria-invalid': true, 'aria-describedby': `e-${name}-err` } : {});
  const problem = (name: keyof Values, message?: string) =>
    (errors[name] || message) && <p id={`e-${name}-err`} role="alert" className="ct-err">{message ?? errors[name]?.message}</p>;
  const colorError = COLOR_FIELDS.map(([k]) => errors.colores?.[k]?.message).find(Boolean);

  function addFont(file: File) {
    setFonts([...fonts, { familia: familyFromFile(file.name), peso: 400, ref: file }]);
  }
  function editFont(i: number, patch: Partial<UploadedFont>) {
    const old = fonts[i]!;
    setFonts(fonts.map((f, j) => (j === i ? { ...f, ...patch } : f)));
    // Si se renombra la familia que usaba el estilo, se sigue usando.
    for (const slot of ['titulos', 'texto'] as const) if (patch.familia && getValues(slot) === old.familia) setValue(slot, patch.familia);
  }

  return (
    <Page
      eyebrow="DISEÑOS"
      title={isNew ? <>Nuevo<br />diseño</> : <>Editar<br />diseño</>}
      lead="Colores, tipografías, logo y formas. Se guarda en tu carpeta como un diseno.json."
      aside={
        <div className="ed-side">
          <h2 className="ct-label font-label">Así va quedando</h2>
          <StylePreview draft={preview} logoUrl={logoUrl} />
          <p className={ratio >= 4.5 ? 'ed-ok' : 'ed-warn'} role="status">
            Texto sobre fondo: contraste {ratio.toFixed(1)}:1. {ratio >= 4.5 ? 'Se lee bien.' : ratio >= 3 ? 'Justo: mejor más contraste.' : 'No se lee: el diseño no se podrá guardar.'}
          </p>
        </div>
      }
    >
      {isNew && (
        <section className="ed-ai" aria-label="Describir el estilo con palabras">
          <h2 className="ct-form-title">Descríbelo con palabras</h2>
          <p className="st-help">Cuenta el tono y para qué lo usarás; la IA rellena el editor y tú lo ajustas. Usa tu clave de OpenAI.</p>
          <div className="ct-fg">
            <label htmlFor="e-describe" className="ct-label font-label">Cómo es tu estilo</label>
            <textarea id="e-describe" className="ct-field ct-textarea" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="Una escuela de surf: luminoso, cercano, con mucho azul y un toque de naranja…" />
          </div>
          <div className="st-actions">
            <Button disabled={suggest.isPending || description.trim().length < 5} onClick={() => suggest.mutate()}>{suggest.isPending ? 'Pensando…' : 'Proponer estilo'}</Button>
          </div>
          {suggest.error && <ErrorBox title="No se ha podido proponer un estilo" error={suggest.error} />}
          {suggest.isSuccess && <p className="st-ok" role="status">Listo: revisa los campos y guarda cuando te guste.</p>}
        </section>
      )}
      <form className="ct-form" noValidate onSubmit={handleSubmit((v) => save.mutate(v))}>
        <fieldset className="ed-section" disabled={save.isPending}>
          <legend className="ed-legend">General</legend>
          <div className="ed-grid">
            <div className="ct-fg ct-full">
              <label htmlFor="e-nombre" className="ct-label font-label">Nombre*</label>
              <input id="e-nombre" className="ct-field" autoComplete="off" maxLength={100} {...described('nombre')} {...register('nombre')} />
              {problem('nombre')}
            </div>
            <div className="ct-fg ct-full">
              <label htmlFor="e-descripcion" className="ct-label font-label">Descripción</label>
              <textarea id="e-descripcion" className="ct-field ct-textarea" rows={3} maxLength={600} {...described('descripcion')} {...register('descripcion')} />
              {problem('descripcion')}
            </div>
            <div className="ct-fg">
              <label htmlFor="e-formato" className="ct-label font-label">Formato</label>
              <select id="e-formato" className="ct-field ct-select" {...register('formato')}>
                {Object.entries(FORMATS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </div>
            <div className="ct-fg" role="group" aria-label="Tipos de producto">
              <span className="ct-label font-label">Sirve para</span>
              <div className="ed-checks">
                {Object.entries(PRODUCT_TYPES).map(([k, label]) => (
                  <label key={k} className="cr-check"><input type="checkbox" value={k} {...register('tipos')} />{label}</label>
                ))}
              </div>
              {problem('tipos')}
            </div>
          </div>
        </fieldset>

        <fieldset className="ed-section" disabled={save.isPending}>
          <legend className="ed-legend">Colores</legend>
          <div className="ed-colors">
            {COLOR_FIELDS.map(([k, label]) => (
              <div key={k} className="ct-fg">
                <label htmlFor={`e-c-${k}`} className="ct-label font-label">{label}</label>
                <div className="ed-color">
                  <input type="color" aria-label={`Selector de ${label.toLowerCase()}`} value={values.colores?.[k] ?? '#000000'}
                    onChange={(e) => setValue(`colores.${k}`, e.target.value, { shouldValidate: true })} />
                  <input id={`e-c-${k}`} className="ct-field font-label" spellCheck={false} maxLength={7} {...register(`colores.${k}`)} />
                </div>
              </div>
            ))}
          </div>
          {problem('colores', colorError)}
        </fieldset>

        <fieldset className="ed-section" disabled={save.isPending}>
          <legend className="ed-legend">Tipografías</legend>
          <div className="ed-grid">
            <div className="ct-fg">
              <label htmlFor="e-titulos" className="ct-label font-label">Títulos</label>
              <select id="e-titulos" className="ct-field ct-select" {...register('titulos')}>{families.map((f) => <option key={f}>{f}</option>)}</select>
            </div>
            <div className="ct-fg">
              <label htmlFor="e-texto" className="ct-label font-label">Texto corrido</label>
              <select id="e-texto" className="ct-field ct-select" {...register('texto')}>{families.map((f) => <option key={f}>{f}</option>)}</select>
            </div>
            <div className="ct-fg ct-full">
              <p className="cr-note">Incluidas: {INCLUDED_FONTS.join(', ')} (licencia SIL OFL). Si subes una, comprueba que su licencia te lo permite.</p>
              {fonts.map((f, i) => (
                <div key={i} className="ed-row">
                  <span className="cr-fname">{f.ref instanceof File ? f.ref.name : f.ref?.split('/').pop()}</span>
                  <input className="ct-field" aria-label={`Nombre de la tipografía ${i + 1}`} value={f.familia} maxLength={60} onChange={(e) => editFont(i, { familia: e.target.value })} />
                  <select className="ct-field ct-select" aria-label={`Peso de la tipografía ${i + 1}`} value={f.peso} onChange={(e) => editFont(i, { peso: Number(e.target.value) })}>
                    {WEIGHTS.map((w) => <option key={w} value={w}>{w}</option>)}
                  </select>
                  <LinkButton aria-label={`Quitar la tipografía ${f.familia}`} onClick={() => {
                    setFonts(fonts.filter((_, j) => j !== i));
                    for (const slot of ['titulos', 'texto'] as const) if (getValues(slot) === f.familia && fonts.filter((g) => g.familia === f.familia).length === 1) setValue(slot, 'Figtree');
                  }}>Quitar</LinkButton>
                </div>
              ))}
              <label className="cr-drop">
                <input type="file" className="cr-file" accept=".woff2,.woff,.ttf,.otf" aria-label="Subir una tipografía" onChange={(e) => { const f = e.target.files?.[0]; if (f) addFont(f); e.target.value = ''; }} />
                <span className="cr-drop-t">Subir una tipografía</span>
                <span className="cr-note">woff2, woff, ttf u otf. Máximo 5 MB.</span>
              </label>
            </div>
          </div>
        </fieldset>

        <fieldset className="ed-section" disabled={save.isPending}>
          <legend className="ed-legend">Formas y movimiento</legend>
          <div className="ed-grid">
            <div className="ct-fg">
              <label htmlFor="e-radio" className="ct-label font-label">Esquinas</label>
              <select id="e-radio" className="ct-field ct-select" {...register('radio')}>{Object.entries(RADII).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </div>
            <div className="ct-fg">
              <label htmlFor="e-boton" className="ct-label font-label">Botones</label>
              <select id="e-boton" className="ct-field ct-select" {...register('boton')}>{Object.entries(BUTTONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </div>
            <div className="ct-fg">
              <label htmlFor="e-transicion" className="ct-label font-label">Transición entre escenas</label>
              <select id="e-transicion" className="ct-field ct-select" {...register('transicion')}>{Object.entries(TRANSITIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </div>
            <div className="ct-fg cr-checks">
              <span className="ct-label font-label">Detalles</span>
              <label className="cr-check"><input type="checkbox" {...register('corchetes')} />Corchetes [ ] en etiquetas y botones</label>
              <label className="cr-check"><input type="checkbox" {...register('esquinasL')} />Esquinas en L decorativas</label>
            </div>
          </div>
        </fieldset>

        <fieldset className="ed-section" disabled={save.isPending}>
          <legend className="ed-legend">Logo y música</legend>
          <div className="ed-grid">
            <div className="ct-fg ct-full">
              <label htmlFor="e-logoNombre" className="ct-label font-label">Nombre de la marca (si no hay imagen)</label>
              <input id="e-logoNombre" className="ct-field" autoComplete="off" maxLength={40} {...described('logoNombre')} {...register('logoNombre')} />
              {problem('logoNombre')}
            </div>
            <FileRow label="Logo para fondos claros" value={claro} accept=".svg,.png,.jpg,.jpeg,.webp" onPick={pickLogo(setClaro)} onClear={() => setClaro(null)} note="SVG, PNG, JPG o WebP. Máximo 2 MB." />
            <FileRow label="Logo para fondos oscuros" value={oscuro} accept=".svg,.png,.jpg,.jpeg,.webp" onPick={pickLogo(setOscuro)} onClear={() => setOscuro(null)} note="Si falta, se deriva del otro." />
            <div className="ct-fg">
              <label htmlFor="e-logoModo" className="ct-label font-label">Cuándo se ve</label>
              <select id="e-logoModo" className="ct-field ct-select" {...register('logoModo')}>{Object.entries(LOGO_MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </div>
            <div className="ct-fg">
              <label htmlFor="e-logoPosicion" className="ct-label font-label">Dónde</label>
              <select id="e-logoPosicion" className="ct-field ct-select" {...register('logoPosicion')}>{Object.entries(LOGO_POSITIONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </div>
            <div className="ct-full">
              <FileRow label="Música" value={musica} accept=".mp3,.wav,.m4a,.ogg" onPick={setMusica} onClear={() => setMusica(null)} note="mp3, wav, m4a u ogg. Máximo 50 MB. Usa solo música con licencia." />
            </div>
          </div>
        </fieldset>

        <RealPreview draft={preview} folder={folder} />

        {save.error && <ErrorBox title="No se ha podido guardar" error={save.error} />}
        <div className="ct-bottom">
          <Button type="submit" disabled={save.isPending || ratio < 3}>{save.isPending ? 'Guardando…' : 'Guardar diseño'}</Button>
          <div className="ct-notes"><a className="ct-again" href="/disenos">Volver a los diseños</a></div>
        </div>
      </form>
    </Page>
  );
}

export function DesignEditorPage({ folder }: { folder?: string }) {
  const draft = useQuery({ queryKey: ['design-draft', folder], queryFn: () => api.designDraft(folder!), enabled: folder !== undefined, gcTime: 0 });
  if (folder === undefined) {
    return <EditorForm key="new" isNew initial={emptyDraft()} />;
  }
  if (!draft.data) {
    return (
      <Page eyebrow="DISEÑOS" title={<>Editar<br />diseño</>}>
        {draft.error ? (
          <ErrorBox title="No se puede editar este diseño" error={draft.error}><a className="ct-again" href="/disenos">Volver a los diseños</a></ErrorBox>
        ) : <Loading />}
      </Page>
    );
  }
  return <EditorForm key={folder} folder={folder} isNew={false} initial={draft.data.draft} />;
}

function emptyDraft(): Draft {
  return {
    nombre: '', descripcion: '', formato: '9:16', tipos: ['video', 'historia', 'carrusel'],
    colores: { fondo: '#fafbfc', secundario: '#e6eff6', acento: '#528cbb', acento2: '#b1eaf2', texto: '#111111' },
    tipografias: { titulos: 'Figtree', texto: 'Figtree' }, incluidas: ['Figtree'], fuentes: [],
    estilo: { radio: 'redondeado', boton: 'solido', corchetes: true, esquinasL: false, transicion: 'deslizar' },
    logo: { nombre: '', claro: null, oscuro: null, modo: 'nunca', posicion: 'arriba_derecha' }, musica: null,
  };
}
