// Salida de terminal sin dependencias. Respeta NO_COLOR y las consolas sin Unicode.
export function capabilities(
  env = process.env,
  platform = process.platform,
  tty = Boolean(process.stdout.isTTY),
  columns = process.stdout.columns || 80,
) {
  const color = !env.NO_COLOR && env.TERM !== 'dumb' && (env.FORCE_COLOR ? env.FORCE_COLOR !== '0' : tty);
  const locale = env.LC_ALL || env.LC_CTYPE || env.LANG || '';
  const unicode =
    env.TERM !== 'dumb' &&
    (platform === 'win32'
      ? Boolean(env.WT_SESSION || env.TERM_PROGRAM === 'vscode')
      : platform === 'darwin' || /utf-?8/i.test(locale));
  const truecolor =
    /truecolor|24bit/i.test(env.COLORTERM ?? '') || Boolean(env.WT_SESSION) || /^(vscode|iTerm\.app)$/.test(env.TERM_PROGRAM ?? '');
  return { color, unicode, tty, truecolor, columns };
}

const paint = (on, code, text) => (on ? `\x1b[${code}m${text}\x1b[0m` : text);

// Colores del símbolo, en el sentido de las agujas desde las 12: [rgb, color de respaldo de 16].
const NAVY = [[48, 84, 166], 34];
const BLUE = [[64, 116, 182], 94];
const TEAL = [[72, 141, 187], 36];
const CYAN = [[97, 203, 216], 96];
const SPOKES = [NAVY, NAVY, CYAN, CYAN, TEAL, TEAL, TEAL, BLUE, BLUE, BLUE, NAVY, NAVY];

const ink = (caps, [rgb, basic], text) =>
  !caps.color ? text : `\x1b[${caps.truecolor ? `38;2;${rgb.join(';')}` : basic}m${text}\x1b[0m`;

/** Radio de la cuadrícula del anillo: 28 columnas por 14 filas (una celda son dos puntos en vertical). */
const SIZE = 28;

/** Radio i-ésimo que pasa por el punto, o -1. */
function spokeAt(x, y) {
  const half = SIZE / 2;
  const [dx, dy] = [(x - half) / half, (y - half) / half];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const [ux, uy] = [Math.sin(a), -Math.cos(a)];
    const along = Math.min(0.94, Math.max(0.56, dx * ux + dy * uy));
    if (Math.hypot(dx - ux * along, dy - uy * along) <= 0.075) return i;
  }
  return -1;
}

/** Símbolo de Tixora: con bloques (medio carácter de resolución) o, en ASCII, con el trazo según el ángulo. */
export function ring(caps) {
  return Array.from({ length: SIZE / 2 }, (_, row) =>
    Array.from({ length: SIZE }, (_, col) => {
      const top = spokeAt(col + 0.5, row * 2 + 0.5);
      const bottom = spokeAt(col + 0.5, row * 2 + 1.5);
      const i = top >= 0 ? top : bottom;
      if (i < 0) return ' ';
      const char = caps.unicode
        ? top >= 0 && bottom >= 0 ? '█' : top >= 0 ? '▀' : '▄'
        : ['|', '/', '/', '-', '\\', '\\'][i % 6];
      return ink(caps, SPOKES[i], char);
    }).join(''),
  );
}

// Letras «ANSI Shadow». En ASCII solo se conserva el cuerpo, con «#».
const GLYPHS = {
  T: ['████████╗', '╚══██╔══╝', '   ██║   ', '   ██║   ', '   ██║   ', '   ╚═╝   '],
  I: ['██╗', '██║', '██║', '██║', '██║', '╚═╝'],
  X: ['██╗  ██╗', '╚██╗██╔╝', ' ╚███╔╝ ', ' ██╔██╗ ', '██╔╝ ██╗', '╚═╝  ╚═╝'],
  O: [' ██████╗ ', '██╔═══██╗', '██║   ██║', '██║   ██║', '╚██████╔╝', ' ╚═════╝ '],
  R: ['██████╗ ', '██╔══██╗', '██████╔╝', '██╔══██╗', '██║  ██║', '╚═╝  ╚═╝'],
  A: [' █████╗ ', '██╔══██╗', '███████║', '██╔══██║', '██║  ██║', '╚═╝  ╚═╝'],
  S: ['███████╗', '██╔════╝', '███████╗', '╚════██║', '███████║', '╚══════╝'],
  U: ['██╗   ██╗', '██║   ██║', '██║   ██║', '██║   ██║', '╚██████╔╝', ' ╚═════╝ '],
  D: ['██████╗ ', '██╔══██╗', '██║  ██║', '██║  ██║', '██████╔╝', '╚═════╝ '],
};

function gradient(caps, line, width) {
  if (!caps.color) return line;
  const at = (t) => {
    if (!caps.truecolor) return [NAVY, BLUE, TEAL, CYAN][Math.min(3, Math.floor(t * 4))];
    return [NAVY[0].map((v, i) => Math.round(v + (CYAN[0][i] - v) * t)), 96];
  };
  return [...line].map((c, i) => (c === ' ' ? c : ink(caps, at(i / width), c))).join('');
}

function word(text, caps) {
  const rows = Array.from({ length: 6 }, (_, r) => [...text].map((c) => GLYPHS[c][r]).join(''));
  const shown = caps.unicode ? rows : rows.slice(0, 5).map((l) => l.replace(/[^█ ]/g, ' ').replaceAll('█', '#'));
  return shown.map((l) => gradient(caps, l, rows[0].length));
}

/** Completo (símbolo y letras), solo letras o una línea, según el ancho de la terminal. */
export function banner(caps = capabilities()) {
  const columns = caps.columns ?? 80;
  if (columns < 48) return `\n  ${gradient(caps, 'T I X O R A   S T U D I O', 25)}\n`;
  const words = [...word('TIXORA', caps), '', ...word('STUDIO', caps)];
  if (columns < 78) return `\n${words.map((l) => ` ${l}`).join('\n')}\n`;
  const symbol = ring(caps);
  const offset = Math.floor((symbol.length - words.length) / 2);
  return `\n${symbol.map((l, i) => `${l}  ${words[i - offset] ?? ''}`.trimEnd()).join('\n')}\n`;
}

/** Datos útiles bajo el dibujo, al estilo msfconsole. */
export function info({ version, url, designs, commands }, caps = capabilities()) {
  const tag = (text) => ink(caps, TEAL, text);
  const rows = [
    ...(url ? [['URL', url]] : []),
    ...(designs === undefined ? [] : [['Diseños', designs === null ? 'sin carpeta: elígela en la aplicación' : String(designs)]]),
    ...commands,
  ];
  const width = Math.max(...rows.map(([k]) => k.length));
  return [
    `       ${tag('=[')} Tixora Studio v${version}`,
    ...rows.map(([k, v]) => `${tag('+ -- --=[')} ${k.padEnd(width)}  ${v}`),
  ].join('\n');
}

export function progressBar(done, total, { color, unicode } = capabilities(), width = 24) {
  const filled = Math.round((width * done) / total);
  const bar = (unicode ? '█' : '#').repeat(filled) + (unicode ? '░' : '-').repeat(width - filled);
  return `[${paint(color, '36', bar)}] ${done}/${total}`;
}

export const marks = ({ color, unicode } = capabilities()) => ({
  ok: paint(color, '32', unicode ? '✔' : '[ok]'),
  fail: paint(color, '31', unicode ? '✖' : '[x]'),
});
