import { readFileSync } from 'node:fs';
import path from 'node:path';
import express, { type ErrorRequestHandler, type Express } from 'express';
import { PROVIDERS, type Provider, type Settings } from './api-types.js';
import type { ConfigStore } from './config-store.js';
import { checkDesignsDir, listFolders } from './folders.js';
import { HttpError } from './http-error.js';
import { DesignLibrary } from './library.js';
import type { SecretStore } from './secrets.js';
import { hostAndOriginGuard, tokenGuard } from './security.js';
import { elevenLabsVoice } from './video/elevenlabs.js';
import type { Providers } from './video/generate.js';
import { openAiPlanner } from './video/openai.js';
import { engineRenderer } from './video/renderer.js';
import { VideoService } from './video/service.js';

export const APP_ID = 'tixora-studio-local';
const TOKEN_PLACEHOLDER = '__STUDIO_TOKEN__';

export interface AppDeps {
  config: ConfigStore;
  secrets: SecretStore;
  token: string;
  /** Puerto real de escucha (se conoce al arrancar). */
  port: () => number;
  /** Carpeta con la web compilada. */
  webDir: string;
  /** Raíz del repositorio: no puede usarse como carpeta de diseños. */
  appRoot: string;
  /** Sustituyen a los proveedores reales (pruebas). */
  providers?: Partial<Providers>;
}

export function createApp(deps: AppDeps): Express {
  const { config, secrets } = deps;
  const app = express();
  app.disable('x-powered-by');
  app.set('case sensitive routing', true);
  app.use(hostAndOriginGuard(deps.port));

  const protectedDirs = [config.dir, deps.appRoot];

  const library = new DesignLibrary(() => config.read().designsDir, protectedDirs);

  const videos = new VideoService({
    config,
    secrets,
    library,
    planner: openAiPlanner({ model: process.env.TIXORA_STUDIO_OPENAI_MODEL || config.read().openaiModel }),
    voice: elevenLabsVoice(),
    renderer: engineRenderer(),
    ...deps.providers,
  });
  // La cola la arranca quien escucha (`main`), cuando el puerto ya es nuestro.
  app.locals.videos = videos;

  async function settings(): Promise<Settings> {
    const { designsDir = null } = config.read();
    const designsDirOk =
      designsDir !== null && (await checkDesignsDir(designsDir, protectedDirs).then(() => true, () => false));
    const keys = { openai: secrets.status('openai'), elevenlabs: secrets.status('elevenlabs') };
    return {
      keys,
      designsDir,
      designsDirOk,
      configDir: config.dir,
      ready: designsDirOk && keys.openai.configured && keys.elevenlabs.configured,
    };
  }

  function provider(value: unknown): Provider {
    const found = PROVIDERS.find((p) => p === value);
    if (!found) throw new HttpError(404, 'NOT_FOUND', 'Proveedor desconocido.');
    return found;
  }

  const api = express.Router({ caseSensitive: true });
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  // Única ruta sin token: sirve para detectar que la aplicación ya está en marcha.
  api.get('/health', (_req, res) => {
    res.json({ app: APP_ID });
  });
  api.use(tokenGuard(deps.token));
  api.use(express.json({ limit: '16kb' }));

  api.get('/settings', async (_req, res) => {
    res.json(await settings());
  });
  api.put('/settings/keys/:provider', async (req, res) => {
    secrets.set(provider(req.params.provider), req.body?.key);
    videos.pump();
    res.json(await settings());
  });
  api.delete('/settings/keys/:provider', async (req, res) => {
    secrets.delete(provider(req.params.provider));
    res.json(await settings());
  });
  api.put('/settings/designs-dir', async (req, res) => {
    const designsDir = await checkDesignsDir(req.body?.path, protectedDirs, req.body?.create === true);
    config.update({ designsDir });
    videos.pump();
    res.json(await settings());
  });
  api.get('/folders', async (req, res) => {
    res.json(await listFolders(req.query.path));
  });
  api.get('/designs', async (_req, res) => {
    res.json(await library.list());
  });
  api.get('/designs/:folder/image', async (req, res) => {
    const { type, body } = await library.image(req.params.folder, req.query.path);
    // Contenido de la carpeta del usuario: si se abriera como documento, sin scripts ni red.
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox").type(type).send(body);
  });
  api.get('/voices', async (_req, res) => {
    res.json({ voices: await videos.voices() });
  });
  api.get('/projects', async (_req, res) => {
    res.json({ projects: await videos.list() });
  });
  api.post('/projects', async (req, res) => {
    res.status(201).json(await videos.create(req.body));
  });
  api.get('/projects/:id', async (req, res) => {
    res.json(await videos.get(req.params.id));
  });
  // Cuerpo binario (application/octet-stream): se escribe en disco según llega.
  api.delete('/projects/:id', async (req, res) => {
    await videos.removeDraft(req.params.id);
    res.json({ ok: true });
  });
  api.put('/projects/:id/attachments', async (req, res) => {
    if (!req.is('application/octet-stream')) throw new HttpError(415, 'BAD_TYPE', 'Envía el fichero como binario.');
    res.json(await videos.attach(req.params.id, req.query.name, req));
  });
  api.post('/projects/:id/generate', async (req, res) => {
    res.status(202).json(await videos.generate(req.params.id));
  });
  api.post('/projects/:id/cancel', async (req, res) => {
    res.json(await videos.cancel(req.params.id));
  });
  api.post('/projects/:id/retry', async (req, res) => {
    res.status(202).json(await videos.retry(req.params.id));
  });
  api.get('/projects/:id/video', async (req, res, next) => {
    const { root, file, name } = await videos.video(req.params.id);
    res.attachment(name);
    res.sendFile(file, { root, cacheControl: false }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  });
  api.use(() => {
    throw new HttpError(404, 'NOT_FOUND', 'Ruta no encontrada.');
  });
  app.use('/api', api);

  app.use(express.static(deps.webDir, { index: false, dotfiles: 'ignore', redirect: false }));
  // El token viaja dentro del HTML: otro origen no puede leerlo (misma política de origen + Host validado).
  app.get(['/', '/index.html', '/ajustes', '/disenos', '/crear', '/videos', '/videos/:id'], (_req, res) => {
    const html = readFileSync(path.join(deps.webDir, 'index.html'), 'utf8');
    res.set('Cache-Control', 'no-store').type('html').send(html.replace(TOKEN_PLACEHOLDER, deps.token));
  });
  app.use(() => {
    throw new HttpError(404, 'NOT_FOUND', 'No encontrado.');
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: { code: error.code, message: error.message } });
      return;
    }
    // Errores del parser de JSON: no repetir ni registrar el cuerpo (puede contener una clave).
    const status = typeof error?.status === 'number' && error.status < 500 ? error.status : 500;
    if (status === 500) console.error('Error interno:', error instanceof Error ? error.message : 'desconocido');
    res.status(status).json({
      error: {
        code: status === 500 ? 'INTERNAL' : 'BAD_REQUEST',
        message: status === 500 ? 'Ha ocurrido un error interno.' : 'Petición no válida.',
      },
    });
  };
  app.use(onError);
  return app;
}
