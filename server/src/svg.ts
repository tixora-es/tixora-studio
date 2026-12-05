import sax from 'sax';

export class SvgError extends Error {}

/**
 * Saneado de SVG por LISTA BLANCA: se reconstruye el documento solo con elementos y atributos permitidos.
 * Se descartan (con sus hijos) scripts, foreignObject, iframe, animaciones, etc. DOCTYPE y declaraciones
 * de entidades se ignoran; cualquier referencia a entidad no estándar invalida el documento. Los href solo
 * admiten fragmentos internos (#id) o imágenes data: raster; url() solo a fragmentos internos.
 */

const ELEMENTS = new Set([
  'svg', 'g', 'defs', 'symbol', 'use', 'title', 'desc', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'pattern', 'image', 'style',
  'filter', 'feGaussianBlur', 'feOffset', 'feBlend', 'feColorMatrix', 'feFlood', 'feComposite', 'feMerge', 'feMergeNode',
  'feDropShadow', 'feMorphology',
]);
const TEXT_ELEMENTS = new Set(['text', 'tspan', 'title', 'desc', 'style']);

const ATTRS = new Set([
  'id', 'class', 'd', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2', 'fx', 'fy', 'points',
  'transform', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray',
  'stroke-dashoffset', 'stroke-opacity', 'opacity', 'fill-opacity', 'fill-rule', 'clip-rule', 'clip-path', 'mask', 'filter',
  'viewBox', 'preserveAspectRatio', 'xmlns', 'xmlns:xlink', 'version', 'offset', 'stop-color', 'stop-opacity',
  'gradientUnits', 'gradientTransform', 'spreadMethod', 'patternUnits', 'patternContentUnits', 'patternTransform',
  'clipPathUnits', 'maskUnits', 'maskContentUnits', 'font-family', 'font-size', 'font-weight', 'font-style',
  'text-anchor', 'dominant-baseline', 'letter-spacing', 'dx', 'dy', 'visibility', 'display', 'style', 'href', 'xlink:href',
  'in', 'in2', 'result', 'stdDeviation', 'values', 'type', 'mode', 'flood-color', 'flood-opacity', 'operator', 'radius',
  'k1', 'k2', 'k3', 'k4', 'color-interpolation-filters', 'filterUnits', 'transform-origin', 'refX', 'refY', 'overflow',
]);

const MAX_NODES = 20000;
const MAX_DEPTH = 64;
/** El saneado es síncrono en el único proceso: un logotipo no necesita más. */
export const MAX_SVG_INPUT = 512 * 1024;
const MAX_OUTPUT = 2 * MAX_SVG_INPUT;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Caracteres de control (salvo tab/LF/CR) fuera del texto válido.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;

/** Quita comentarios CSS en tiempo lineal (una regex sería cuadrática con muchos `/*` sin cerrar). */
function stripComments(v: string): string | null {
  let out = '';
  let from = 0;
  for (let open = v.indexOf('/*'); open !== -1; open = v.indexOf('/*', from)) {
    const close = v.indexOf('*/', open + 2);
    if (close === -1) return null;
    out += v.slice(from, open);
    from = close + 2;
  }
  return out + v.slice(from);
}

/** Decodifica escapes CSS (\HHHHHH + espacio opcional, \c) y elimina comentarios CSS. null = dudoso. */
export function decodeCss(v: string): string | null {
  let t = stripComments(v);
  if (t === null) return null; // comentario sin cerrar
  t = t.replace(/\\([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|\\([^\r\n\f0-9a-fA-F])/g, (_m, hex: string | undefined, ch: string | undefined) => {
    if (ch !== undefined) return ch;
    const cp = parseInt(hex as string, 16);
    return cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff) ? '\uFFFD' : String.fromCodePoint(cp);
  });
  if (t.includes('\\')) return null; // barra residual (escape de salto de línea, etc.): ante la duda, fuera
  return t;
}

/**
 * Lista blanca de valores CSS/atributos: se decodifican escapes y comentarios ANTES de evaluar; solo se admite
 * url() a fragmentos internos y nada de import/expression/image-set/src/javascript/data. Ante la duda -> false.
 */
function safeCssValue(v: string): boolean {
  const dec = decodeCss(v);
  if (dec === null) return false;
  const low = dec.toLowerCase().replace(/\s+/g, ' ');
  if (/javascript\s*:|vbscript\s*:|expression\s*\(|@import|@charset|@namespace|image-set\s*\(|-webkit-image-set|(^|[\s;{,])src\s*[:(]|\bsrc\s*\(|behavior\s*:|-moz-binding|data\s*:|image\s*\(|cross-fade|element\s*\(|paint\s*\(/.test(low)) return false;
  // Cada `url(` debe apuntar a un fragmento interno. Se comprueba anclado en su posición y con longitud acotada:
  // el coste es lineal (los espacios ya están colapsados).
  const target = /(['"]?) ?#[\w.:-]{1,200} ?\1 ?\)/y;
  for (const m of low.matchAll(/url ?\( ?/g)) {
    target.lastIndex = m.index + m[0].length;
    if (!target.test(low)) return false;
  }
  return true;
}

function safeHref(v: string): boolean {
  const t = v.trim();
  if (t.startsWith('#')) return /^#[\w.:-]+$/.test(t);
  return /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(t) && t.length < MAX_SVG_INPUT;
}

function safeAttr(name: string, value: string): boolean {
  if (CONTROL.test(value)) return false;
  if (name === 'href' || name === 'xlink:href') return safeHref(value);
  if (name === 'xmlns' || name === 'xmlns:xlink') return /^(http:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink))$/.test(value);
  return safeCssValue(value);
}

export function sanitizeSvg(input: Buffer | string): Buffer {
  if (input.length > MAX_SVG_INPUT) throw new SvgError(`El SVG supera ${MAX_SVG_INPUT / 1024} KB`);
  const text = (Buffer.isBuffer(input) ? input.toString('utf8') : input).replace(/^\uFEFF/, '');
  const parser = sax.parser(true, { lowercase: false, trim: false, normalize: false, xmlns: false, position: false });
  const out: string[] = [];
  const stack: { emitted: boolean; name: string }[] = [];
  let skipDepth = 0;
  let nodes = 0;
  let rootSeen = false;
  let rootClosed = false;
  let invalid: string | null = null;
  // El CSS se evalúa entero al cerrar <style>: troceado (CDATA, comentarios) podría esquivar el filtro.
  let css = '';

  const fail = (m: string) => { if (!invalid) invalid = m; };

  parser.onerror = (e) => { fail(e.message.split('\n')[0]); parser.error = null as never; };
  parser.ondoctype = () => { /* DOCTYPE descartado */ };
  parser.onprocessinginstruction = () => { /* <?xml ...?> y PI descartados */ };
  parser.oncomment = () => { /* comentarios descartados */ };

  parser.onopentag = (tag) => {
    if (invalid) return;
    nodes++;
    if (nodes > MAX_NODES || stack.length + skipDepth > MAX_DEPTH) return fail('SVG demasiado complejo');
    const name = tag.name;
    if (!rootSeen) {
      if (name !== 'svg') return fail('El elemento raíz no es svg');
      rootSeen = true;
    } else if (rootClosed) {
      return fail('Contenido tras el elemento raíz');
    }
    if (skipDepth > 0 || !ELEMENTS.has(name) || stack.at(-1)?.name === 'style') {
      skipDepth++;
      return;
    }
    let attrs = '';
    let hasXmlns = false;
    for (const [k, v] of Object.entries(tag.attributes as Record<string, string>)) {
      if (!ATTRS.has(k) || /^on/i.test(k)) continue;
      if (name === 'use' && (k === 'href' || k === 'xlink:href') && !v.trim().startsWith('#')) continue;
      if (!safeAttr(k, v)) continue;
      if (k === 'xmlns') hasXmlns = true;
      attrs += ` ${k}="${esc(v)}"`;
    }
    if (name === 'svg' && !hasXmlns) attrs = ` xmlns="http://www.w3.org/2000/svg"${attrs}`;
    out.push(`<${name}${attrs}>`);
    stack.push({ emitted: true, name });
  };

  const onText = (t: string) => {
    if (invalid || skipDepth > 0 || stack.length === 0) return;
    const top = stack[stack.length - 1]!;
    if (!TEXT_ELEMENTS.has(top.name)) return;
    if (CONTROL.test(t)) return fail('Caracteres no válidos');
    if (top.name === 'style') css += t;
    else out.push(escText(t));
  };
  parser.ontext = onText;
  parser.oncdata = onText;

  parser.onclosetag = () => {
    if (invalid) return;
    if (skipDepth > 0) { skipDepth--; return; }
    const top = stack.pop();
    if (!top) return;
    if (top.name === 'style') {
      if (safeCssValue(css)) out.push(escText(css)); // CSS no seguro: <style> queda vacío.
      css = '';
    }
    out.push(`</${top.name}>`);
    if (stack.length === 0) rootClosed = true;
  };

  try {
    parser.write(text).close();
  } catch {
    fail('SVG mal formado');
  }
  if (!invalid && !rootClosed) fail('SVG incompleto');
  const result = out.join('');
  if (invalid || !result.startsWith('<svg')) {
    throw new SvgError('El SVG no es válido o no se puede sanear');
  }
  const buf = Buffer.from(result, 'utf8');
  if (buf.length > MAX_OUTPUT) throw new SvgError('El SVG saneado es demasiado grande');
  return buf;
}
