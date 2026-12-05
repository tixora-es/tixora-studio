import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const go = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/nav', () => ({ go }));

const key = (configured: boolean) => ({ configured, masked: configured ? '••••1234' : null });
const settings = (openai: boolean, elevenlabs: boolean, folder: boolean) => ({
  keys: { openai: key(openai), elevenlabs: key(elevenlabs) },
  designsDir: folder ? '/d' : null, designsDirOk: folder, configDir: '/cfg', ready: openai && elevenlabs && folder,
});
const design = (voz: boolean) => ({
  folder: 'uno', ok: true, errors: [], samples: [],
  info: { nombre: 'Estilo uno', descripcion: '', ancho: 1080, alto: 1920, tipos: ['video'], colores: [], video: { voz, musica: false } },
});
const project = (estado: string, extra: object = {}) => ({
  id: 'p1', creado: '2026-01-01T10:00:00Z', titulo: 'Mi vídeo', encargo: 'Un encargo', diseno: 'uno', duracionS: 20, voz: null,
  musica: false, subtitulos: false, adjuntos: [], producto: 'video', serie: null, piezas: [], rehacer: null, estado, progreso: 0.4, error: null, salidas: [], ...extra,
});

type Route = (body: unknown) => [number, unknown];
function open(path: string, routes: Record<string, Route>) {
  window.history.pushState({}, '', path);
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, addListener() {} }) as unknown as MediaQueryList;
  const calls: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
    calls.push({ method: init.method!, url, body });
    const route = routes[`${init.method} ${url.split('?')[0]}`];
    const [status, json] = route ? route(body) : [404, { error: { code: 'NOT_FOUND', message: 'no' } }];
    return new Response(JSON.stringify(json), { status });
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><App /></QueryClientProvider>);
  return calls;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); go.mockClear(); window.history.pushState({}, '', '/'); });

const ok = (json: unknown): Route => () => [200, json];

describe('guía de primer uso', () => {
  it('indica lo que falta y no deja crear', async () => {
    open('/', { 'GET /api/settings': ok(settings(false, false, false)) });
    expect(await screen.findByText(/la clave de OpenAI, la clave de ElevenLabs, la carpeta de diseños/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Empezar a crear/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('con todo puesto ofrece crear', async () => {
    open('/', {
      'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok({ designs: [design(true)] }),
      'GET /api/projects': ok({ projects: [] }),
    });
    expect((await screen.findByRole('link', { name: /Empezar a crear/ })).getAttribute('href')).toBe('/crear');
  });
  it('/crear explica qué falta', async () => {
    open('/crear', { 'GET /api/settings': ok(settings(false, true, true)), 'GET /api/designs': ok({ designs: [design(true)] }) });
    expect(await screen.findByText('Falta la clave de OpenAI.')).toBeTruthy();
    expect(screen.queryByLabelText('Qué quieres contar*')).toBeNull();
  });
});

describe('crear', () => {
  const base = (voz: boolean) => ({
    'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok({ designs: [design(voz)] }),
  });
  it('solo ofrece lo que el diseño admite y envía el encargo', async () => {
    const calls = open('/crear', {
      ...base(false), 'POST /api/projects': () => [201, project('borrador')],
      'POST /api/projects/p1/generate': () => [202, project('en_cola')],
    });
    fireEvent.change(await screen.findByLabelText('Qué quieres contar*'), { target: { value: 'Un vídeo sobre pan' } });
    expect(screen.queryByLabelText('Con voz')).toBeNull();
    expect(screen.queryByLabelText('Música del diseño')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Generar vídeo/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/videos/p1'));
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      diseno: 'uno', encargo: 'Un vídeo sobre pan', duracionS: 20, voz: null, musica: false, subtitulos: false,
    });
  });
  it('si falla al generar borra el borrador y conserva lo escrito', async () => {
    const calls = open('/crear', {
      ...base(false), 'POST /api/projects': () => [201, project('borrador')],
      'POST /api/projects/p1/generate': () => [409, { error: { code: 'NO_KEY', message: 'Falta la clave de OpenAI en Ajustes.' } }],
      'DELETE /api/projects/p1': ok({ ok: true }),
    });
    const brief = (await screen.findByLabelText('Qué quieres contar*')) as HTMLTextAreaElement;
    fireEvent.change(brief, { target: { value: 'Un vídeo sobre pan' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar vídeo/ }));
    expect(await screen.findByText('Falta la clave de OpenAI en Ajustes.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
    expect(brief.value).toBe('Un vídeo sobre pan');
    expect(go).not.toHaveBeenCalled();
  });
  it('con voz exige elegirla antes de gastar nada', async () => {
    const calls = open('/crear', { ...base(true), 'GET /api/voices': ok({ voices: [{ id: 'voz_1', nombre: 'Ana' }] }) });
    fireEvent.change(await screen.findByLabelText('Qué quieres contar*'), { target: { value: 'Un vídeo sobre pan' } });
    fireEvent.click(screen.getByLabelText('Con voz'));
    await screen.findByText('Ana');
    fireEvent.click(screen.getByRole('button', { name: /Generar vídeo/ }));
    expect(await screen.findByText('Elige una voz.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
});

describe('progreso e historial', () => {
  it('muestra el progreso y cancela', async () => {
    let state = 'renderizando';
    open('/videos/p1', {
      'GET /api/projects/p1': () => [200, project(state)],
      'POST /api/projects/p1/cancel': () => { state = 'cancelado'; return [200, project(state)]; },
    });
    expect((await screen.findByRole('progressbar')).getAttribute('aria-valuenow')).toBe('40');
    fireEvent.click(screen.getByText('Cancelar la generación'));
    expect(await screen.findByText('Has cancelado esta generación.')).toBeTruthy();
  });
  it('explica el error y reintenta', async () => {
    const calls = open('/videos/p1', {
      'GET /api/projects/p1': ok(project('error', { error: 'OpenAI ha rechazado la clave.' })),
      'POST /api/projects/p1/retry': () => [202, project('en_cola')],
    });
    expect(await screen.findByText('OpenAI ha rechazado la clave.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/ }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/projects/p1/retry')).toBe(true));
  });
  it('lista los vídeos con enlace al detalle', async () => {
    open('/videos', { 'GET /api/projects': ok({ projects: [project('completado')] }) });
    expect((await screen.findByRole('link', { name: /Mi vídeo/ })).getAttribute('href')).toBe('/videos/p1');
  });
});

describe('historias y carruseles', () => {
  const options = {
    min: 5, max: 10, formatos: ['animacion', 'imagen', 'mixto'], duracionS: 5, ancho: 1080, alto: 1350,
    voz: false, musica: false, numeracion: true,
  };
  const both = {
    folder: 'dos', ok: true, errors: [], samples: [],
    info: {
      nombre: 'Estilo dos', descripcion: '', ancho: 1080, alto: 1920, tipos: ['historia', 'carrusel'], colores: [],
      series: { carrusel: options, historia: { ...options, min: 1, ancho: 1080, alto: 1920, voz: true, numeracion: false } },
    },
  };
  const base = { 'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok({ designs: [both] }) };

  it('carrusel: límites del diseño, sin audio y cuerpo enviado', async () => {
    const calls = open('/crear?producto=carrusel', {
      ...base, 'POST /api/projects': () => [201, project('borrador')],
      'POST /api/projects/p1/generate': () => [202, project('en_cola')],
    });
    fireEvent.change(await screen.findByLabelText('Qué quieres contar*'), { target: { value: 'Cinco consejos' } });
    expect((screen.getByRole('radio', { name: /Vídeo/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByLabelText('Con voz')).toBeNull();
    expect(screen.getByText('Los carruseles no llevan audio.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Número de piezas'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar serie/ }));
    expect(await screen.findByText('Entre 5 y 10 piezas.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Número de piezas'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Tipo de pieza'), { target: { value: 'imagen' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar serie/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/videos/p1'));
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      producto: 'carrusel', diseno: 'dos', encargo: 'Cinco consejos', piezas: 6, formato: 'imagen', numeracion: true,
      duracionS: 5, voz: null, musica: false, subtitulos: false,
    });
  });
  it('historias: la voz se ofrece apagada', async () => {
    open('/crear?producto=historia', base);
    expect(((await screen.findByLabelText('Con voz')) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText('Número de piezas') as HTMLInputElement).value).toBe('1');
  });
  it('detalle: piezas con rol, descarga y rehacer una sola', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const done = project('completado', {
      producto: 'carrusel', serie: { total: 2, formato: 'imagen', numeracion: true },
      piezas: [
        { n: 1, tipo: 'imagen', rol: 'portada', salida: 'pieza-01-v1.png' },
        { n: 2, tipo: 'imagen', rol: 'cierre', salida: 'pieza-02-v1.png' },
      ],
    });
    const calls = open('/videos/p1', {
      'GET /api/projects/p1': ok(done), 'GET /api/projects/p1/pieces/1/file': ok({}), 'GET /api/projects/p1/pieces/2/file': ok({}),
      'POST /api/projects/p1/pieces/2/redo': () => [202, done],
    });
    expect(await screen.findByText('[ Portada ]')).toBeTruthy();
    expect(screen.getByText('[ Cierre ]')).toBeTruthy();
    expect((await screen.findByRole('link', { name: 'Descargar la pieza 2' })).getAttribute('download')).toBe('p1-pieza-02-v1.png');
    expect(screen.getByRole('button', { name: /Descargar todo/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer la pieza 2' }));
    fireEvent.change(screen.getByLabelText('Qué cambiar (opcional)'), { target: { value: 'más corta' } });
    fireEvent.click(screen.getByRole('button', { name: '[ Rehacer ]' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      url: '/api/projects/p1/pieces/2/redo', body: { instrucciones: 'más corta' },
    }));
  });
});
