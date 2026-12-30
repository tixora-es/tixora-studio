import { timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import express, { type ErrorRequestHandler, type Express, type RequestHandler } from 'express';
import { PROVIDERS, type Provider, type SavedKey, type Settings } from './api-types.js';
import type { ConfigStore } from './config-store.js';
import { CONTROL_HEADER } from './control.js';
import { checkDesignsDir, listFolders } from './folders.js';
import { HttpError } from './http-error.js';
import { DesignEditor } from './design-editor.js';
import { DesignLibrary } from './library.js';
import type { SecretStore } from './secrets.js';
import { hostAndOriginGuard, tokenGuard } from './security.js';
import { elevenLabsVoice } from './video/elevenlabs.js';
import type { Providers } from './video/generate.js';
import { ProviderError } from './video/http.js';
import { openAiPlanner } from './video/openai.js';
import { engineRenderer } from './video/renderer.js';
import { engineMedia } from './video/propio/media.js';
import { openAiTranscriber } from './video/propio/transcript.js';
import { VideoService } from './video/service.js';
import { PipelineError } from './video/types.js';
import { zip } from './zip.js';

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
  /** Permite consultar y parar esta instancia desde la terminal (`npm run status`, `npm stop`). */
  control?: { token: string; stop: () => void };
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

  const providers: Providers = {
    planner: openAiPlanner({ model: process.env.TIXORA_STUDIO_OPENAI_MODEL || config.read().openaiModel }),
    voice: elevenLabsVoice(),
    renderer: engineRenderer(1, () => {
      // La variable de entorno permite probar otros renderizadores de Chrome (angle, egl, swiftshader…).
      const forced = process.env.TIXORA_STUDIO_GL;
      const known = ['swangle', 'swiftshader', 'angle', 'angle-egl', 'egl', 'vulkan'] as const;
      return known.find((g) => g === forced) ?? config.read().graficos ?? 'software';
    }),
    media: engineMedia(),
    transcriber: openAiTranscriber(),
    ...deps.providers,
  };
  const videos = new VideoService({ config, secrets, library, ...providers });
  const editor = new DesignEditor({
    library,
    planner: providers.planner,
    renderer: providers.renderer,
    key: () => {
      const key = secrets.get('openai');
      if (!key) throw new HttpError(409, 'NO_KEY', 'Falta la clave de OpenAI en Ajustes.');
      return key;
    },
    inUse: (folder) => videos.designInUse(folder),
  });
  /** Se cancela si el navegador cierra la conexión antes de terminar. */
  const abortOnClose = (res: express.Response) => {
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) abort.abort();
    });
    return abort.signal;
  };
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
      // ElevenLabs es opcional: solo hace falta para las piezas con voz.
      ready: designsDirOk && keys.openai.configured,
      graficos: config.read().graficos ?? 'software',
    };
  }

  /** La clave se guarda aunque la prueba falle (puede no haber red); aquí solo se informa. */
  async function checkKey(name: Provider): Promise<SavedKey['check']> {
    const target = name === 'openai' ? providers.planner : providers.voice;
    const key = secrets.get(name);
    if (!key || !target.check) return { ok: true, message: null };
    try {
      await target.check(key);
      return { ok: true, message: null };
    } catch (error) {
      // Una clave restringida de OpenAI puede generar guiones sin poder listar modelos: no es un fallo.
      if (name === 'openai' && error instanceof ProviderError && error.reason.permission === 'api.model.read') {
        return { ok: true, message: null };
      }
      const message = error instanceof PipelineError ? error.message : 'No se ha podido comprobar la clave.';
      return { ok: false, message };
    }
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
  if (deps.control) {
    const { token, stop } = deps.control;
    const expected = Buffer.from(token);
    const guard: RequestHandler = (req, _res, next) => {
      const given = Buffer.from(String(req.headers[CONTROL_HEADER] ?? ''));
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
        return next(new HttpError(403, 'BAD_TOKEN', 'No autorizado.'));
      }
      next();
    };
    api.get('/control/status', guard, (_req, res) => {
      res.json({ pid: process.pid });
    });
    api.post('/control/stop', guard, (_req, res) => {
      res.on('finish', stop);
      res.json({ pid: process.pid });
    });
  }
  api.use(tokenGuard(deps.token));
  const smallJson = express.json({ limit: '16kb' });
  api.use((req, res, next) => (req.method === 'PUT' && /^\/projects\/[^/]+\/transcript$/.test(req.path) ? next() : smallJson(req, res, next)));

  api.get('/settings', async (_req, res) => {
    res.json(await settings());
  });
  api.put('/settings/keys/:provider', async (req, res) => {
    const name = provider(req.params.provider);
    secrets.set(name, req.body?.key);
    const check = await checkKey(name);
    videos.pump();
    res.json({ ...(await settings()), check } satisfies SavedKey);
  });
  // La prueba no gasta créditos: así Ajustes no da por buena una clave que ya no funciona.
  api.get('/settings/keys/:provider/check', async (req, res) => {
    res.json(await checkKey(provider(req.params.provider)));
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
  api.put('/settings/graphics', async (req, res) => {
    const graficos = req.body?.graficos;
    if (graficos !== 'software' && graficos !== 'gpu') throw new HttpError(400, 'BAD_REQUEST', 'Valor no válido.');
    config.update({ graficos });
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
  api.get('/designs/:folder/draft', async (req, res) => {
    res.json({ draft: await editor.draft(req.params.folder) });
  });
  api.get('/designs/:folder/asset', async (req, res) => {
    const { type, body } = await library.asset(req.params.folder, req.query.path);
    res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox").type(type).send(body);
  });
  api.post('/designs/suggest', async (req, res) => {
    res.json({ draft: await editor.suggest(req.body, abortOnClose(res)) });
  });
  api.post('/designs/preview', async (req, res) => {
    const png = await editor.preview(req.body, abortOnClose(res));
    res.type('png').send(png);
  });
  api.post('/designs', async (req, res) => {
    res.status(201).json(await editor.create(req.body?.draft));
  });
  api.put('/designs/:folder', async (req, res) => {
    res.json(await editor.update(req.params.folder, req.body?.draft));
  });
  api.post('/designs/:folder/duplicate', async (req, res) => {
    res.status(201).json(await editor.duplicate(req.params.folder, req.body?.nombre));
  });
  api.delete('/designs/:folder', async (req, res) => {
    await editor.remove(req.params.folder);
    res.json({ ok: true });
  });
  api.put('/designs/:folder/files', async (req, res) => {
    if (!req.is('application/octet-stream')) throw new HttpError(415, 'BAD_TYPE', 'Envía el fichero como binario.');
    res.json(await editor.upload(req.params.folder, req.query.kind, req.query.name, req));
  });
  api.get('/voices', async (_req, res) => {
    res.json({ voices: await videos.voices() });
  });
  api.get('/voices/:id', async (req, res) => {
    res.json(await videos.checkVoice(req.params.id));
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
  api.put('/projects/:id/source', async (req, res) => {
    if (!req.is('application/octet-stream')) throw new HttpError(415, 'BAD_TYPE', 'Envía el fichero como binario.');
    res.json(await videos.source(req.params.id, req.query.name, req));
  });
  api.get('/projects/:id/transcript', async (req, res) => {
    res.json(await videos.transcript(req.params.id));
  });
  // Una transcripción entera no cabe en el límite general.
  api.put('/projects/:id/transcript', express.json({ limit: '256kb' }), async (req, res) => {
    res.status(202).json(await videos.correct(req.params.id, req.body));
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
    const { root, file, name } = await videos.video(req.params.id, req.query.formato);
    res.attachment(name);
    res.sendFile(file, { root, cacheControl: false }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  });
  const pieceNumber = (value: unknown) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new HttpError(404, 'NOT_FOUND', 'Esa pieza no existe.');
    return n;
  };
  api.post('/projects/:id/pieces/:n/redo', async (req, res) => {
    res.status(202).json(await videos.redo(req.params.id, pieceNumber(req.params.n), req.body));
  });
  api.get('/projects/:id/pieces/:n/file', async (req, res, next) => {
    const { root, file, name } = await videos.piece(req.params.id, pieceNumber(req.params.n));
    res.attachment(name);
    res.sendFile(file, { root, cacheControl: false }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  });
  const sceneNumber = (value: unknown) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 1 || n > 12) throw new HttpError(404, 'NOT_FOUND', 'Esa escena no existe.');
    return n;
  };
  api.post('/projects/:id/approve', async (req, res) => {
    res.status(202).json(await videos.approve(req.params.id));
  });
  api.post('/projects/:id/scenes/:n/redo', async (req, res) => {
    res.status(202).json(await videos.redoScene(req.params.id, sceneNumber(req.params.n), req.body));
  });
  api.get('/projects/:id/scenes/:n/preview', async (req, res, next) => {
    const { root, file } = await videos.scenePreview(req.params.id, sceneNumber(req.params.n));
    res.sendFile(file, { root, cacheControl: false }, (error) => {
      if (error && !res.headersSent) next(error);
    });
  });
  api.post('/projects/:id/save-design', async (req, res) => {
    res.json(await videos.saveFreeDesign(req.params.id, req.body?.nombre));
  });
  api.get('/projects/:id/zip', async (req, res) => {
    const { name, files } = await videos.allPieces(req.params.id);
    res.attachment(name);
    await pipeline(Readable.from(zip(files)), res);
  });
  api.use(() => {
    throw new HttpError(404, 'NOT_FOUND', 'Ruta no encontrada.');
  });
  app.use('/api', api);

  app.use(express.static(deps.webDir, { index: false, dotfiles: 'ignore', redirect: false }));
  // El token viaja dentro del HTML: otro origen no puede leerlo (misma política de origen + Host validado).
  app.get(['/', '/index.html', '/ajustes', '/disenos', '/disenos/nuevo', '/disenos/editar', '/crear', '/videos', '/videos/:id'], (_req, res) => {
    const html = readFileSync(path.join(deps.webDir, 'index.html'), 'utf8');
    res.set('Cache-Control', 'no-store').type('html').send(html.replace(TOKEN_PLACEHOLDER, deps.token));
  });
  app.use((req, res) => {
    // En el navegador, una pantalla con salida en vez de JSON (sin token: no hace falta).
    if (req.method === 'GET' && req.accepts(['json', 'html']) === 'html') {
      res.status(404).type('html').send('<!doctype html><html lang="es"><meta charset="utf-8"><title>No encontrado · Tixora Studio</title><h1>Esta página no existe</h1><p><a href="/">Volver al inicio</a></p>');
      return;
    }
    throw new HttpError(404, 'NOT_FOUND', 'No encontrado.');
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: { code: error.code, message: error.message } });
      return;
    }
    // Fallos de OpenAI, ElevenLabs o del render: el mensaje ya está pensado para el usuario (sin claves ni cuerpos).
    if (error instanceof PipelineError) {
      res.status(502).json({ error: { code: 'PROVIDER', message: error.message } });
      return;
    }
    // Errores del parser de JSON: no repetir ni registrar el cuerpo (puede contener una clave).
    const status = typeof error?.status === 'number' && error.status < 500 ? error.status : 500;
    if (status === 500) console.error('Error interno:', error instanceof Error ? error.message : 'desconocido');
    res.status(status).json({
      error: {
        code: status === 500 ? 'INTERNAL' : 'BAD_REQUEST',
        message: status === 500 ? 'Algo ha fallado. Vuelve a intentarlo' : 'Petición no válida.',
      },
    });
  };
  app.use(onError);
  return app;
}
