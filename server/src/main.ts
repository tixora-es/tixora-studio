import { existsSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { APP_ID, createApp } from './app.js';
import { ConfigStore } from './config-store.js';
import { clearState, writeState } from './control.js';
import { ensurePrivateDir } from './files.js';
import { isOurApp, listenPersistent, PortBusyError } from './listen.js';
import { configDir } from './paths.js';
import { SecretStore } from './secrets.js';
import { newToken } from './security.js';
import type { VideoService } from './video/service.js';

export async function run(args: string[] = []): Promise<void> {
  const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const webDir = path.join(appRoot, 'web', 'dist');
  if (!existsSync(path.join(webDir, 'index.html'))) throw new Error('Falta la web compilada: npm run setup');

  const dir = configDir();
  ensurePrivateDir(dir);
  const config = new ConfigStore(dir);
  let port = 0;
  const controlToken = newToken();
  let stop: () => void = () => process.exit(0);
  const app = createApp({
    config, secrets: new SecretStore(dir), token: newToken(), port: () => port, webDir, appRoot,
    control: { token: controlToken, stop: () => stop() },
  });
  const videos = app.locals.videos as VideoService;
  const server = http.createServer(app);
  // Subir un vídeo adjunto puede tardar más que el límite por defecto de Node.
  server.requestTimeout = 15 * 60_000;

  try {
    port = await listenPersistent(server, config, args.includes('--new-port'));
  } catch (error) {
    if (!(error instanceof PortBusyError)) throw error;
    if (await isOurApp(error.port, APP_ID)) {
      console.log(`Tixora Studio ya está en marcha: http://127.0.0.1:${error.port}/`);
      return;
    }
    console.error(`El puerto ${error.port} lo está usando otro programa.\nPara elegir otro: npm start -- --new-port`);
    process.exitCode = 1;
    return;
  }

  console.log(`\nTixora Studio en marcha: http://127.0.0.1:${port}/\nPara cerrarlo: Ctrl+C\n`);

  writeState(dir, { pid: process.pid, port, token: controlToken });
  videos.start();

  let stopping = false;
  stop = () => {
    if (stopping) return;
    stopping = true;
    clearState(dir, controlToken);
    videos.markInterrupted();
    server.close();
    server.closeAllConnections();
    // Margen para cerrar el navegador de render; el trabajo se reanuda al volver a arrancar.
    const force = setTimeout(() => process.exit(0), 10_000);
    return void videos.shutdown().finally(() => {
      clearTimeout(force);
      process.exit(0);
    });
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await run(process.argv.slice(2));
}
