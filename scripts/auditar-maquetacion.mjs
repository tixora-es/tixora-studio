// Verificador de maquetación: monta cada diseño con textos extremos, pinta fotogramas reales y mide
// cajas fuera de zona, solapes, texto diminuto, texto tapado o recortado, cara tapada y contraste.
//   node scripts/auditar-maquetacion.mjs <carpeta de diseños> <carpeta de salida> [--solo=id,id] [--variante=max|min|largas]
// Necesita `npm run build`. Las imágenes y el vídeo de prueba los genera el propio script.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync, inflateSync, crc32 } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(root, p)).href);
const spec = await imp('engine/dist-spec/index.js').then((m) => m.default ?? m);
const engine = await imp('engine/dist-node/node/index.js').then((m) => m.default ?? m);
const { loadDesign } = await imp('server/dist/design.js');
const { assembleSpec, assemblePiece } = await imp('server/dist/video/assemble.js');
const { assemblePropio } = await imp('server/dist/video/propio/assemble.js');
const { parsePropio } = await imp('server/dist/video/propio/plan.js');
const { startAssetServer } = await imp('server/dist/video/assets.js');

const [designsDir, outDir, ...flags] = process.argv.slice(2);
if (!designsDir || !outDir) throw new Error('Uso: node scripts/auditar-maquetacion.mjs <diseños> <salida>');
const flag = (name) => flags.find((f) => f.startsWith(`--${name}=`))?.split('=')[1];
const only = flag('solo')?.split(',');
const variants = flag('variante') ? [flag('variante')] : ['max', 'largas', 'min'];
mkdirSync(outDir, { recursive: true });

// ---------------------------------------------------------------- imágenes de prueba (PNG sin dependencias)
function png(w, h, pixel) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(pixel(x, y), y * (w * 4 + 1) + 1 + x * 4);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body) >>> 0, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const images = [
  png(1600, 400, (x, y) => [x % 200 < 100 ? 240 : 30, y % 100 < 50 ? 200 : 60, 120, 255]),
  png(300, 1400, (x, y) => [250, 250, y % 200 < 100 ? 250 : 40, 255]),
  png(600, 600, (x, y) => ((x - 300) ** 2 + (y - 300) ** 2 < 200 ** 2 ? [20, 20, 20, 255] : [0, 0, 0, 0])),
];

function decode(buffer) {
  let at = 8;
  let w, h, channels;
  const data = [];
  while (at < buffer.length) {
    const size = buffer.readUInt32BE(at);
    const type = buffer.toString('ascii', at + 4, at + 8);
    const body = buffer.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') [w, h, channels] = [body.readUInt32BE(0), body.readUInt32BE(4), body[9] === 6 ? 4 : 3];
    if (type === 'IDAT') data.push(body);
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = w * channels;
  const px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? px[y * stride + i - channels] : 0;
      const b = y ? px[(y - 1) * stride + i] : 0;
      const c = y && i >= channels ? px[(y - 1) * stride + i - channels] : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      px[y * stride + i] = (raw[y * (stride + 1) + 1 + i] + [0, a, b, (a + b) >> 1, paeth][filter]) & 255;
    }
  }
  return { w, h, channels, px };
}

// ---------------------------------------------------------------- textos extremos
const LONG = 'La automatización transforma cómo atiendes a tus clientes: menos esperas, más tiempo para ti y todo ordenado sin esfuerzo alguno cada día del año ';
const HARD = 'Electroencefalografistas desproporcionadísimamente INTERNACIONALIZACIÓN ¿PEQUEÑÍN? 🚀✨ otorrinolaringológicamente ';
function text(variant, max) {
  if (variant === 'min') return max < 3 ? 'Ya' : 'Sí';
  const source = variant === 'largas' ? HARD : LONG;
  return spec.recortarPalabras(source.repeat(Math.ceil(max / source.length) + 1), max);
}
function fake(schema, variant, key = '') {
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum[variant === 'min' ? 0 : schema.enum.length - 1];
  const union = schema.anyOf ?? schema.oneOf;
  if (union) return fake(union.find((s) => s.type !== 'null') ?? union[0], variant, key);
  if (schema.type === 'object') return Object.fromEntries(Object.entries(schema.properties ?? {}).map(([k, v]) => [k, fake(v, variant, k)]));
  if (schema.type === 'array') {
    if (['cambiosS', 'medios'].includes(key)) return [];
    const n = variant === 'min' ? Math.max(schema.minItems ?? 1, 1) : Math.min(schema.maxItems ?? 4, 8);
    return Array.from({ length: n }, () => fake(schema.items ?? {}, variant, key));
  }
  if (schema.type === 'string') {
    if (key === 'id') return 'm1';
    if (/color/i.test(key)) return '#777777';
    if (/url|web|dominio/i.test(key)) return variant === 'min' ? 'a.es' : 'www.unadireccionlarguisima.es';
    return text(variant, Math.min(schema.maxLength ?? 120, 200));
  }
  if (schema.type === 'number' || schema.type === 'integer') {
    if (variant === 'min') return schema.minimum ?? 0;
    return Math.min(schema.maximum ?? 9999999, /indice|medio|resaltar|decimales/i.test(key) ? 0 : 9999999);
  }
  if (schema.type === 'boolean') return variant !== 'min' && !/transparent|noche/i.test(key);
  return undefined;
}

const { z } = await imp('node_modules/zod/index.js');
function scenes(variant, ids) {
  return ids.flatMap((id) => {
    const meta = spec.COMPONENTES_META[id];
    const schema = z.toJSONSchema(meta.propsSchema, { io: 'input', unrepresentable: 'any' });
    let props = fake(schema, variant);
    if (id === 'tabla_animada') props.filas = props.filas.map((f) => props.columnas.map((_, i) => f[i % f.length]));
    let parsed = spec.parsePropsDe(id, props);
    if (!parsed.ok) {
      // Se quitan los campos opcionales que no admiten un valor inventado.
      const required = new Set(schema.required ?? []);
      props = Object.fromEntries(Object.entries(props).filter(([k]) => required.has(k)));
      parsed = spec.parsePropsDe(id, props);
    }
    if (!parsed.ok) return (console.warn(`  (sin probar ${id}/${variant}: ${parsed.errors[0]})`), []);
    const media = meta.minMedios > 0 || meta.categoria === 'medios' || /captura|imagen|movil|navegador/.test(id);
    const medios = media ? Array.from({ length: Math.max(1, meta.minMedios) }, (_, i) => ({ adjunto: i % images.length, movimiento: 'ninguno' })) : [];
    return [{ componente: id, props: parsed.data ?? parsed.props ?? props, narracion: 'uno dos tres', duracionS: 3, fondo: 'fondo', medios }];
  });
}

const words = (seconds) => {
  const list = 'Hoy te cuento cómo automatizar las respuestas a tus clientes sin perder el trato personal y ahorrando horas'.split(' ');
  return Array.from({ length: Math.floor(seconds / 0.4) }, (_, i) => ({ palabra: list[i % list.length], inicio: i * 0.4, fin: i * 0.4 + 0.35 }));
};

// ---------------------------------------------------------------- análisis
const inter = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const rgb = (color) => (color.match(/\d+(\.\d+)?/g) ?? [0, 0, 0]).slice(0, 3).map(Number);

function analyse(report, background, W, H, serie) {
  const u = Math.min(W, H) / 1080;
  const m = spec.margenesInterfaz(W, H);
  const found = [];
  const add = (tipo, texto, detalle) => found.push({ tipo, texto, detalle });
  for (const t of report.textos) {
    const label = t.texto;
    // La numeración de una serie vive a propósito en el borde.
    const counter = serie && /^[\d\s/·.\-→]+$/.test(label);
    if (!counter && (t.x < m.left - 2 || t.y < m.top - 2 || t.x + t.w > W - m.right + 2 || t.y + t.h > H - m.bottom + 2))
      add('fuera', label, `x=${t.x | 0} y=${t.y | 0} w=${t.w | 0} h=${t.h | 0}`);
    if (t.px < spec.TEXTO_MIN_SECUNDARIO * u) add('diminuto', label, `${t.px}px`);
    else if (t.px < spec.TEXTO_MIN * u) add('pequeño', label, `${t.px}px`);
    if (t.tapadoPor) add('tapado', label, t.tapadoPor);
    if (t.recortado > 0.12) add('recortado', label, `${Math.round(t.recortado * 100)}%`);
    if (background && !t.sombra) {
      const k = background.w / W;
      const ink = spec.luminancia(...rgb(t.color));
      const ratios = [];
      for (let iy = 1; iy < 6; iy++)
        for (let ix = 1; ix < 16; ix++) {
          const px = Math.floor((t.x + (t.w * ix) / 16) * k);
          const py = Math.floor((t.y + (t.h * iy) / 6) * k);
          if (px < 0 || py < 0 || px >= background.w || py >= background.h) continue;
          const at = (py * background.w + px) * background.channels;
          ratios.push(spec.contraste(ink, spec.luminancia(background.px[at], background.px[at + 1], background.px[at + 2])));
        }
      ratios.sort((a, b) => a - b);
      const worst = ratios[Math.floor(ratios.length * 0.2)];
      if (worst !== undefined && worst < (t.px >= 40 * u ? 3 : 3.5)) add('contraste', label, `${worst.toFixed(1)}:1 ${t.color}`);
    }
  }
  for (let i = 0; i < report.textos.length; i++)
    for (let j = i + 1; j < report.textos.length; j++) {
      const a = report.textos[i];
      const b = report.textos[j];
      // Las letras sueltas son animaciones letra a letra, cifras rodantes y comillas decorativas.
      if (a.grupo === b.grupo || a.texto === b.texto || Math.min(a.texto.length, b.texto.length) < 2) continue;
      if (inter(a, b) > 0.2 * Math.min(a.w * a.h, b.w * b.h)) add('solape', `${a.texto} ↔ ${b.texto}`, '');
    }
  if (report.cara) {
    const face = { x: report.cara.x ?? 0, y: report.cara.y ?? 0, w: report.cara.w ?? 0, h: report.cara.h ?? 0 };
    for (const g of report.graficos) if (g.tipo !== 'pantalla' && inter(g, face) > 0.03 * face.w * face.h) add('cara', g.tipo, `${g.x | 0},${g.y | 0} ${g.w | 0}x${g.h | 0}`);
  }
  return found;
}

// ---------------------------------------------------------------- montaje
const assets = await startAssetServer();
const bundleDir = await engine.bundleEngine();
const mediaUrls = [];
for (const image of images) mediaUrls.push({ src: await assets.add('.png', image), type: 'imagen' });

async function urlsFor(design, dir) {
  const map = new Map();
  const walk = async (folder) => {
    for (const entry of readdirSync(path.join(dir, folder), { withFileTypes: true })) {
      const rel = folder ? `${folder}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!['muestras'].includes(entry.name)) await walk(rel);
      } else if (/\.(woff2?|ttf|otf|png|jpe?g|webp|svg|mp4|webm|wav|mp3)$/i.test(entry.name)) map.set(rel, await assets.add(path.extname(rel), path.join(dir, rel)));
    }
  };
  await walk('');
  return (relative) => map.get(relative);
}

function propioMoments(variant, count) {
  const t = (n) => text(variant, n);
  const items = Array.from({ length: variant === 'min' ? 1 : 5 }, () => ({ icono: 'idea', texto: t(60), detalle: t(90) }));
  const base = [
    { tipo: 'titular', antes: t(40), clave: t(28), despues: t(40) },
    { tipo: 'tarjeta_lista', titulo: t(40), items: items.map(() => t(50)) },
    { tipo: 'tarjeta_captura', titulo: t(40), adjuntos: [0] },
    { tipo: 'etiquetas', items },
    { tipo: 'dividida', titulo: t(40), items },
    { tipo: 'tarjeta_cifra', titulo: t(40), cifra: variant === 'min' ? '1' : '1.234.567 €', texto: t(50) },
    { tipo: 'pantalla', titulo: t(40), esquema: 'flujo', items },
    { tipo: 'tarjeta_calendario', titulo: t(40), dias: [3, 12, 25] },
    { tipo: 'tarjeta_galeria', titulo: t(40), adjuntos: [0, 1, 2] },
    { tipo: 'pantalla', titulo: t(40), esquema: 'comparacion', items },
    { tipo: 'pantalla', titulo: t(40), esquema: 'tarjetas', items },
    { tipo: 'pantalla', titulo: t(40), esquema: 'cifra', cifra: variant === 'min' ? '1' : '1.234.567 €', items },
  ];
  return base.slice(0, count).map((moment, i) => ({ ...moment, desde: i * 10, hasta: i * 10 + 9, apartado: `${t(24)}` }));
}

async function cases(folder) {
  const loaded = await loadDesign(designsDir, folder);
  if (!loaded.design) return (console.warn(`${folder}: ${loaded.errors[0]}`), []);
  const { dir } = loaded;
  // Sin transiciones: a medio cambio de escena dos pantallas se cruzan a propósito.
  const design = { ...loaded.design, transicion: { ...loaded.design.transicion, activa: false } };
  const asset = await urlsFor(design, dir);
  const dir0 = path.join(outDir, folder);
  const out = [];
  if (design.videoPropio) {
    // Fondo blanco con ruido: el peor caso para el contraste sobre vídeo.
    const frame = path.join(dir0, 'fondo-ruido.png');
    const clip = path.join(dir0, 'fondo-ruido.mp4');
    writeFileSync(frame, png(540, 960, (x, y) => ((x * 7 + y * 13) % 11 < 2 ? [150, 150, 150, 255] : [255, 255, 255, 255])));
    await engine.ejecutarBinario('ffmpeg', ['-y', '-loop', '1', '-i', path.resolve(frame), '-t', '31', '-r', '30', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', path.resolve(clip)]);
    const still = await assets.add('.mp4', clip);
    for (const variant of variants)
      for (const face of ['arriba', 'centro']) {
        // Bloques de seis momentos para no superar la duración máxima.
        for (let part = 0; part < 2; part++) {
          const list = propioMoments(variant, 12).slice(part * 6, part * 6 + 6).map((m, i) => ({ ...m, desde: i * 10, hasta: i * 10 + 9 }));
          const timed = words(30).map((w, i) => ({ ...w, inicio: i * 0.4 }));
          const parsed = parsePropio(
            { titulo: 'Prueba', cabecera: { chip: text(variant, 20), nombre: text(variant, 40) }, momentos: list, claves: ['automatizar'], cierre: part ? { palabra: variant === 'min' ? 'SÍ' : 'AUTOMATIZACIÓN', texto: text(variant, 60) } : null },
            { design, prompt: '', words: timed, durationS: 30, images: 3, face },
            true,
          );
          if (!parsed.ok) {
            console.warn(`${folder}: ${parsed.errors[0]}`);
            continue;
          }
          const video = assemblePropio({ design, plan: parsed.plan, words: timed, durationS: 30, videoSrc: still, voiceSrc: still, music: false, subtitles: true, images: mediaUrls.map((m) => m.src), asset });
          video.audio = { voz: video.audio.voz, musica: null, efectos: [] };
          const frames = video.propio.momentos.map((m) => ({ id: `${m.tipo}${m.esquema ? '-' + m.esquema : m.contenido ? '-' + m.contenido : ''}`, t: Math.min(m.hastaS - 0.25, m.desdeS + 2.4) }));
          if (video.propio.cierre) frames.push({ id: 'cierre', t: 29.5 });
          out.push({ name: `${variant}-${face}-${part}`, video, frames });
        }
      }
    return out;
  }
  const type = design.producto.tiposAdmitidos[0];
  const ids = spec.COMPONENTE_IDS.filter((id) => id !== 'panorama' && (id !== 'objeto3d' || /3d|voxel/.test(folder)) && (id !== 'escena_voxel' || /voxel|3d/.test(folder)));
  for (const variant of variants) {
    const list = scenes(variant, ids);
    const size = type === 'video' ? 12 : 10;
    for (let part = 0; part * size < list.length; part++) {
      const chunk = list.slice(part * size, part * size + size);
      const media = mediaUrls;
      try {
        if (type === 'video') {
          const video = assembleSpec({
            plan: { escenas: chunk, cierre: variant === 'min' ? { titular: 'Ya', boton: 'a.es' } : { titular: text(variant, 60), boton: text(variant, 40) } },
            design, durationS: 30, voice: null, music: false, subtitles: true, media, asset,
          });
          // Voz de mentira para que se pinten los subtítulos en su banda.
          video.subtitulos.activos = true;
          video.audio = { voz: { src: mediaUrls[0].src, palabras: words(video.formato.duracionFrames / video.formato.fps) }, musica: null, efectos: [] };
          const frames = video.escenas.map((e) => ({ id: e.componente, t: e.desdeS + (e.hastaS - e.desdeS) * 0.85 }));
          out.push({ name: `${variant}-${part}`, video, frames });
        } else {
          chunk.forEach((scene, i) => {
            const piece = { tipo: type === 'carrusel' ? 'imagen' : 'animacion', escenas: [scene], etiqueta: text(variant, 24) };
            const video = assemblePiece({ type, design, piece, n: i + 1, total: chunk.length, role: design.producto.porTipo[type].roles[0]?.id, numbering: true, durationS: 8, voice: null, music: false, subtitles: false, media, asset });
            video.audio = { voz: null, musica: null, efectos: [] };
            out.push({ name: `${variant}-${part}-${i}`, video, serie: true, frames: [{ id: scene.componente, t: video.formato.duracionFrames / video.formato.fps - 0.1 }] });
          });
        }
      } catch (error) {
        console.warn(`${folder}/${variant}: no se monta (${error.message.replace(/\s+/g, ' ').slice(0, 300)})`);
      }
    }
  }
  return out;
}

const all = [];
const summary = {};
try {
  for (const folder of readdirSync(designsDir).sort()) {
    if (folder.startsWith('_') || folder.startsWith('.') || (only && !only.includes(folder))) continue;
    if (!readdirSync(designsDir, { withFileTypes: true }).find((e) => e.name === folder)?.isDirectory()) continue;
    const dir = path.join(outDir, folder);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    let stills = 0;
    let defects = 0;
    for (const item of await cases(folder)) {
      const { video, frames } = item;
      const list = frames.map((f, i) => ({ ...f, frame: Math.round(f.t * video.formato.fps), outputPath: path.join(dir, `${item.name}-${String(i).padStart(2, '0')}-${f.id}.png`) }));
      const reports = new Map();
      // Con varios renders a la vez, Remotion a veces no encuentra puerto libre: se reintenta.
      for (let intento = 0; intento < 3; intento++)
      try {
        await engine.renderStillsAt({ spec: video, bundleDir, stills: list, scale: 0.4, auditar: 'medir', onLog: (line) => {
          if (line.startsWith('[auditoria]')) { const r = JSON.parse(line.slice(11)); reports.set(r.frame, r); }
        } });
        await engine.renderStillsAt({ spec: video, bundleDir, stills: list.map((s) => ({ ...s, outputPath: s.outputPath.replace(/\.png$/, '.fondo.png') })), scale: 0.4, auditar: 'fondo' });
        break;
      } catch (error) {
        if (intento < 2 && /free port|ERR_CONNECTION|ERR_SOCKET/.test(error.message)) continue;
        console.warn(`${folder}/${item.name}: fallo al pintar (${error.message.split('\n')[0].slice(0, 300)})`);
        all.push({ diseno: folder, caso: item.name, tipo: 'render', texto: error.message.slice(0, 200) });
      }
      for (const still of list) {
        const report = reports.get(Math.min(still.frame, video.formato.duracionFrames - 1));
        const back = still.outputPath.replace(/\.png$/, '.fondo.png');
        if (!report) continue;
        stills++;
        const found = analyse(report, decode(readFileSync(back)), video.formato.ancho, video.formato.alto, item.serie);
        rmSync(back);
        defects += found.length;
        all.push(...found.map((f) => ({ diseno: folder, caso: item.name, escena: still.id, png: still.outputPath, ...f })));
      }
    }
    summary[folder] = { fotogramas: stills, defectos: defects };
    console.log(`${folder}: ${stills} fotogramas, ${defects} avisos`);
    writeFileSync(path.join(outDir, `${folder}.json`), JSON.stringify({ ...summary[folder], lista: all.filter((d) => d.diseno === folder) }, null, 1));
  }
} finally {
  await assets.close();
}
const byType = {};
for (const d of all) byType[d.tipo] = (byType[d.tipo] ?? 0) + 1;
console.log('Total:', JSON.stringify(byType));
