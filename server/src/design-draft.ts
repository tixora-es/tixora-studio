// El modelo del editor (`Draft`) y su traducción de ida y vuelta a un diseno.json. Todo son datos: el motor valida el
// resultado con el mismo esquema que usa para cargar cualquier diseño.
import { FORMATOS, MODOS_LOGO, TIPOS_TRANSICION } from '@studio-local/engine/spec';
import { z } from 'zod';
import { contrast } from './contrast.js';
import { type Json, DESIGN_FORMAT, type Design } from './design.js';
import { relativePathError } from './design-files.js';
import { CATALOG_FAMILIES, catalogFont, FONT_CATALOG } from './fonts-catalog.js';
import { PRODUCT_TYPES, type ProductType } from './product-schema.js';

export const DRAFT_FORMATS = ['9:16', '4:5', '1:1', '16:9', '21:9'] as const;
export type DraftFormat = (typeof DRAFT_FORMATS)[number];

/** Zonas seguras razonables para cada lienzo (donde no conviene poner texto). */
const SAFE: Record<DraftFormat, { top: number; bottom: number; left: number; right: number }> = {
  '9:16': { top: 220, bottom: 340, left: 80, right: 80 },
  '4:5': { top: 120, bottom: 160, left: 80, right: 80 },
  '1:1': { top: 100, bottom: 100, left: 80, right: 80 },
  '16:9': { top: 80, bottom: 100, left: 120, right: 120 },
  '21:9': { top: 60, bottom: 60, left: 160, right: 160 },
};

// Saltos de línea y tabulaciones sí; el resto de caracteres de control, no.
// eslint-disable-next-line no-control-regex
const NO_CONTROL = /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/;
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'usa un color #rrggbb');
const family = z.string().trim().min(1).max(60).regex(/^[\p{L}\p{N} _.\-]+$/u, 'nombre de tipografía con caracteres no válidos');
/** Ruta relativa dentro de la carpeta del diseño; el motor comprueba además que el fichero exista y sea del tipo correcto. */
const asset = () => z.string().max(300).refine((v) => !relativePathError(v), 'ruta no válida');

export const RADIOS = ['cuadrado', 'suave', 'redondeado', 'pildora'] as const;
export const BOTONES = ['solido', 'contorno', 'flecha', 'texto'] as const;
export const TRANSICIONES = ['ninguna', ...TIPOS_TRANSICION] as const;
export const POSICIONES_LOGO = ['arriba_derecha', 'arriba_izquierda', 'abajo_izquierda', 'abajo_derecha', 'arriba_centro', 'abajo_centro', 'centro'] as const;

export const DraftSchema = z.strictObject({
  nombre: z.string().trim().min(1, 'Pon un nombre.').max(100).regex(NO_CONTROL, 'el nombre no puede tener caracteres de control'),
  descripcion: z.string().trim().max(600).regex(NO_CONTROL, 'la descripción no puede tener caracteres de control').default(''),
  formato: z.enum(DRAFT_FORMATS),
  tipos: z.array(z.enum(PRODUCT_TYPES)).min(1, 'Elige al menos un tipo de producto.').max(3),
  colores: z.strictObject({ fondo: hex, secundario: hex, acento: hex, acento2: hex, texto: hex }),
  tipografias: z.strictObject({ titulos: family, texto: family }),
  /** Familias del catálogo de la app cuyos ficheros se copian al diseño. */
  incluidas: z.array(z.enum(CATALOG_FAMILIES)).max(8).default([]),
  /** Fuentes subidas al diseño (rutas dentro de `fuentes/`). */
  fuentes: z.array(z.strictObject({ familia: family, peso: z.number().int().min(100).max(900), src: asset() })).max(12).default([]),
  estilo: z.strictObject({
    radio: z.enum(RADIOS),
    boton: z.enum(BOTONES),
    corchetes: z.boolean(),
    esquinasL: z.boolean(),
    transicion: z.enum(TRANSICIONES),
  }),
  logo: z.strictObject({
    nombre: z.string().trim().max(40).default(''),
    claro: asset().nullable().default(null),
    oscuro: asset().nullable().default(null),
    modo: z.enum(MODOS_LOGO),
    posicion: z.enum(POSICIONES_LOGO),
  }),
  musica: asset().nullable().default(null),
});
export type Draft = z.infer<typeof DraftSchema>;

export function defaultDraft(): Draft {
  return {
    nombre: 'Mi diseño',
    descripcion: '',
    formato: '9:16',
    tipos: [...PRODUCT_TYPES],
    colores: { fondo: '#fafbfc', secundario: '#e6eff6', acento: '#528cbb', acento2: '#b1eaf2', texto: '#111111' },
    tipografias: { titulos: 'Figtree', texto: 'Figtree' },
    incluidas: ['Figtree'],
    fuentes: [],
    estilo: { radio: 'redondeado', boton: 'solido', corchetes: true, esquinasL: false, transicion: 'deslizar' },
    logo: { nombre: '', claro: null, oscuro: null, modo: 'nunca', posicion: 'arriba_derecha' },
    musica: null,
  };
}

// ---------------------------------------------------------------- legibilidad
export { contrast };

/** Reglas que el esquema no expresa: tipografías disponibles y texto legible. `strict`: lo que se exige a la IA. */
export function checkDraft(draft: Draft, strict = false, keep?: Draft['tipografias']): string[] {
  const errors: string[] = [];
  const families = new Set([...draft.incluidas, ...draft.fuentes.map((f) => f.familia)]);
  // Un diseño importado puede usar una tipografía que el editor no ve: se respeta mientras no se cambie.
  if (keep) for (const slot of ['titulos', 'texto'] as const) if (draft.tipografias[slot] === keep[slot]) families.add(keep[slot]);
  for (const slot of ['titulos', 'texto'] as const) {
    if (!families.has(draft.tipografias[slot])) {
      errors.push(`tipografias.${slot}: «${draft.tipografias[slot]}» no está entre las tipografías incluidas ni subidas`);
    }
  }
  const { colores } = draft;
  const min = strict ? 4.5 : 3;
  const ratio = contrast(colores.texto, colores.fondo);
  if (ratio < min) {
    errors.push(`colores: el texto apenas se lee sobre el fondo (contraste ${ratio.toFixed(1)}:1; hace falta al menos ${min}:1)`);
  }
  if (strict) {
    const second = contrast(colores.texto, colores.secundario);
    if (second < 3.5) errors.push(`colores: el texto apenas se lee sobre el color secundario (contraste ${second.toFixed(1)}:1; mínimo 3,5:1)`);
    const accent = contrast(colores.acento, colores.fondo);
    if (accent < 3) errors.push(`colores: el acento casi no se distingue del fondo (contraste ${accent.toFixed(1)}:1; mínimo 3:1)`);
  }
  if (draft.logo.modo !== 'nunca' && !draft.logo.claro && !draft.logo.oscuro && !draft.logo.nombre) {
    errors.push('logo: para mostrar el logo sube una imagen o escribe el nombre de la marca');
  }
  return errors;
}

// ---------------------------------------------------------------- nombre → carpeta
export function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return RESERVED.test(slug) ? `${slug}-diseno` : slug || 'diseno';
}

/** Nombres que Windows reserva para dispositivos: no valen como carpeta ni como fichero. */
export const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;

export function uniqueSlug(name: string, taken: (id: string) => boolean): string {
  const base = slugify(name);
  if (!taken(base)) return base;
  for (let n = 2; n < 1000; n++) {
    const id = `${base}-${n}`;
    if (!taken(id)) return id;
  }
  return `${base}-${Date.now().toString(36)}`;
}

// ---------------------------------------------------------------- Draft → diseno.json
const keyOf = (ancho: number, alto: number): DraftFormat | null =>
  DRAFT_FORMATS.find((k) => FORMATOS[k].ancho === ancho && FORMATOS[k].alto === alto) ?? null;

function productBlock(type: ProductType, format: DraftFormat): Json {
  const { ancho, alto } = FORMATOS[format];
  const serie = type !== 'video';
  const max = type === 'video' ? 1 : 10;
  const min = type === 'carrusel' ? 2 : 1;
  return {
    pieza: {
      admite: type === 'video' ? ['animacion'] : ['animacion', 'imagen'],
      ancho,
      alto,
      aspecto: format,
      ...(serie ? { duracionS: 8 } : {}),
    },
    zonasSeguras: { ...SAFE[format] },
    piezas: { min, max, observado: { min, max } },
    roles: [],
    serie: null,
    continuidad: null,
    voz: { presente: false, admitida: type !== 'carrusel', nota: '' },
    salida: type === 'video' ? ['mp4'] : ['mp4', 'png'],
    bucle: null,
    origen: 'estimado',
    estimado: [],
  };
}

const isObject = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const obj = (v: unknown): Json => (isObject(v) ? v : {});

/** Ficheros del catálogo que hay que copiar a `fuentes/` del diseño. */
export function includedFiles(draft: Draft): string[] {
  return draft.incluidas.flatMap((familia) => {
    const font = catalogFont(familia);
    return font ? [...font.archivos.map((a) => a.file), font.licencia] : [];
  });
}

/**
 * El diseno.json que corresponde al borrador. Con `existing` se conserva todo lo que el editor no gestiona
 * (estructura, recursos, subtítulos, efectos de sonido, gráficos…): editar un diseño no puede estropearlo.
 */
export function draftToRaw(draft: Draft, id: string, existing?: Json): Json {
  const old = existing ?? {};
  const oldTema = obj(old.tema);
  const { ancho, alto } = FORMATOS[draft.formato];
  const oldFormato = obj(old.formato);
  const sameCanvas = oldFormato.ancho === ancho && oldFormato.alto === alto;

  const oldProducto = obj(old.producto);
  const porTipo: Json = {};
  const oldPorTipo = obj(oldProducto.porTipo);
  for (const type of draft.tipos) {
    const prev = oldPorTipo[type];
    const prevPieza = obj(obj(prev).pieza);
    // Un tipo que ya existía conserva su configuración mientras el lienzo no cambie.
    porTipo[type] = isObject(prev) && prevPieza.ancho === ancho && prevPieza.alto === alto ? prev : productBlock(type, draft.formato);
  }

  const known = new Map(
    (Array.isArray(oldTema.fuentes) ? oldTema.fuentes : []).filter(isObject).map((f) => [String(f.src), f] as const),
  );
  const fuentes: Json[] = [];
  const seen = new Set<string>();
  const add = (familia: string, peso: number, src: string) => {
    if (seen.has(src)) return;
    seen.add(src);
    fuentes.push({ ...obj(known.get(src)), familia, peso, src });
  };
  for (const familia of draft.incluidas) {
    for (const a of catalogFont(familia)?.archivos ?? []) add(familia, a.peso, `fuentes/${a.file}`);
  }
  for (const f of draft.fuentes) add(f.familia, f.peso, f.src);

  const oldTipo = obj(oldTema.tipografias);
  const { titulos, texto } = draft.tipografias;
  const tipografias = {
    ...oldTipo,
    titulos,
    texto,
    subtitulos: typeof oldTipo.subtitulos === 'string' ? oldTipo.subtitulos : titulos,
    etiqueta: typeof oldTipo.etiqueta === 'string' ? oldTipo.etiqueta : texto,
  };

  const oldLogo = obj(old.logo);
  const logo: Json = { ...oldLogo, modo: draft.logo.modo, posicion: draft.logo.posicion };
  const imagenes = { srcClaro: draft.logo.claro, srcOscuro: draft.logo.oscuro };
  for (const [key, value] of Object.entries(imagenes)) {
    if (value) logo[key] = value;
    else delete logo[key];
  }
  // Una sola imagen sirve para las dos versiones: la otra se deriva en monocromo.
  if (!draft.logo.claro && !draft.logo.oscuro) for (const key of ['iconoClaro', 'iconoOscuro']) delete logo[key];
  if (draft.logo.nombre) logo.nombre = draft.logo.nombre;
  else delete logo.nombre;
  if (draft.logo.claro || draft.logo.oscuro) logo.variante ??= 'lockup';

  const oldTransicion = obj(old.transicion);
  const transicion =
    draft.estilo.transicion === 'ninguna'
      ? { ...oldTransicion, activa: false }
      : { ...oldTransicion, activa: true, tipo: draft.estilo.transicion };

  const audio = { ...obj(old.audio) };
  if (draft.musica) {
    audio.musica = { volumen: 0.25, ducking: true, fundidos: true, ...obj(audio.musica), src: draft.musica };
  } else delete audio.musica;

  const raw: Json = {
    ...old,
    esquema: DESIGN_FORMAT,
    id,
    nombre: draft.nombre,
    descripcion: draft.descripcion,
    formato: sameCanvas ? oldFormato : { ancho, alto, fps: 30, duracionFrames: 450, escala: 1 },
    producto: { ...oldProducto, esquema: 'tixora-producto/1', tiposAdmitidos: [...draft.tipos], porTipo },
    zonasSeguras: sameCanvas && isObject(old.zonasSeguras) ? old.zonasSeguras : { ...SAFE[draft.formato] },
    tema: {
      ...oldTema,
      colores: { ...obj(oldTema.colores), ...draft.colores },
      tipografias,
      fuentes,
      formas: {
        ...obj(oldTema.formas),
        radio: draft.estilo.radio,
        boton: draft.estilo.boton,
        corchetes: draft.estilo.corchetes,
        esquinasL: draft.estilo.esquinasL,
      },
    },
    logo,
    transicion,
    audio,
  };
  return raw;
}

// ---------------------------------------------------------------- diseño → Draft
const six = (c: string): string => {
  const m = /^#([0-9a-f]{3,8})$/i.exec(c);
  if (!m) return '#000000';
  const v = m[1]!;
  return `#${v.length === 3 ? [...v].map((x) => x + x).join('') : v.slice(0, 6)}`.toLowerCase();
};

/** Lo que el editor muestra de un diseño ya válido. */
export function designToDraft(design: Design): Draft {
  const { tema, logo, audio, producto, formato, transicion } = design;
  const catalogFiles = new Map<string, string>(FONT_CATALOG.flatMap((f) => f.archivos.map((a): [string, string] => [`fuentes/${a.file}`, f.familia])));
  const incluidas = new Set<string>();
  const fuentes: Draft['fuentes'] = [];
  for (const f of tema.fuentes) {
    const fromCatalog = catalogFiles.get(f.src);
    if (fromCatalog) incluidas.add(fromCatalog);
    else fuentes.push({ familia: f.familia, peso: f.peso, src: f.src });
  }
  const aspect = keyOf(formato.ancho, formato.alto) ?? '9:16';
  const { colores } = tema;
  return {
    nombre: design.nombre,
    descripcion: design.descripcion.slice(0, 600),
    formato: aspect,
    tipos: [...producto.tiposAdmitidos],
    colores: {
      fondo: six(colores.fondo),
      secundario: six(colores.secundario),
      acento: six(colores.acento),
      acento2: six(colores.acento2),
      texto: six(colores.texto),
    },
    tipografias: { titulos: tema.tipografias.titulos, texto: tema.tipografias.texto },
    incluidas: [...incluidas] as Draft['incluidas'],
    fuentes,
    estilo: {
      radio: tema.formas.radio,
      boton: tema.formas.boton,
      corchetes: tema.formas.corchetes,
      esquinasL: tema.formas.esquinasL,
      transicion: transicion.activa ? transicion.tipo : 'ninguna',
    },
    logo: {
      nombre: logo.nombre ?? '',
      claro: logo.srcClaro ?? null,
      oscuro: logo.srcOscuro ?? null,
      modo: logo.modo,
      posicion: logo.posicion,
    },
    musica: audio.musica?.src ?? null,
  };
}
