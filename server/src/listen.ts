import { randomInt } from 'node:crypto';
import http from 'node:http';
import type { ConfigStore } from './config-store.js';

export const HOST = '127.0.0.1';
// Por debajo de los rangos efímeros de Linux/Windows/macOS, para que el puerto siga libre en el siguiente arranque.
const PORT_MIN = 20000;
const PORT_MAX = 32000;

export class PortBusyError extends Error {
  constructor(readonly port: number) {
    super(`El puerto ${port} está ocupado.`);
  }
}

function tryListen(server: http.Server, port: number): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException) => {
      server.off('listening', onListening);
      // EACCES: puertos reservados por Windows.
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') resolve(false);
      else reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve(true);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen({ port, host: HOST, exclusive: true });
  });
}

/** Escucha solo en 127.0.0.1: puerto al azar la primera vez y el mismo en adelante. */
export async function listenPersistent(server: http.Server, config: ConfigStore, newPort = false): Promise<number> {
  const saved = newPort ? undefined : config.read().port;
  if (saved !== undefined) {
    if (await tryListen(server, saved)) return saved;
    throw new PortBusyError(saved);
  }
  for (let attempt = 0; attempt < 50; attempt++) {
    const port = randomInt(PORT_MIN, PORT_MAX);
    if (await tryListen(server, port)) {
      config.update({ port });
      return port;
    }
  }
  throw new Error('No se ha encontrado un puerto libre.');
}

/** ¿El puerto lo ocupa otra instancia de esta aplicación? */
export function isOurApp(port: number, appId: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get({ host: HOST, port, path: '/api/health', timeout: 1500 }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += String(chunk).slice(0, 200)));
      res.on('end', () => resolve(body === JSON.stringify({ app: appId })));
      res.on('error', () => resolve(false));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
  });
}
