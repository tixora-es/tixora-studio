// Servidor efímero por render: solo 127.0.0.1, ruta con token y lista cerrada de ficheros copiados a una carpeta temporal.
import { randomBytes } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const TYPES: Record<string, string> = {
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg',
};

export interface AssetServer {
  /** Copia un fichero (o su contenido ya saneado) y devuelve su URL. */
  add(extension: string, source: string | Buffer): Promise<string>;
  close(): Promise<void>;
}

export async function startAssetServer(): Promise<AssetServer> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'studio-render-'));
  const prefix = `/${randomBytes(24).toString('hex')}/`;
  const files = new Map<string, { file: string; type: string }>();
  const server = http.createServer((req, res) => {
    const url = (req.url ?? '').split('?')[0]!;
    const entry = url.startsWith(prefix) ? files.get(url.slice(prefix.length)) : undefined;
    if (!entry || (req.method !== 'GET' && req.method !== 'HEAD')) return void res.writeHead(404).end();
    const size = statSync(entry.file).size;
    const headers: http.OutgoingHttpHeaders = {
      'Content-Type': entry.type,
      'Accept-Ranges': 'bytes',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    };
    let start = 0;
    let end = size - 1;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (range && (range[1] || range[2])) {
      if (range[1]) {
        start = Number(range[1]);
        if (range[2]) end = Math.min(end, Number(range[2]));
      } else start = Math.max(0, size - Number(range[2]));
      if (start > end) return void res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
      headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    }
    headers['Content-Length'] = end - start + 1;
    res.writeHead(headers['Content-Range'] ? 206 : 200, headers);
    if (req.method === 'HEAD' || size === 0) return void res.end();
    const stream = createReadStream(entry.file, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}${prefix}`;
  let count = 0;
  return {
    async add(extension, source) {
      const ext = extension.toLowerCase();
      const type = TYPES[ext];
      if (!type) throw new Error('Tipo de fichero no servible');
      const name = `${count++}${ext}`;
      const file = path.join(dir, name);
      if (typeof source === 'string') await copyFile(source, file);
      else await writeFile(file, source);
      files.set(name, { file, type });
      return base + name;
    },
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await rm(dir, { recursive: true, force: true });
    },
  };
}
