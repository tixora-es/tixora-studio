import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const go = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/nav', () => ({ go }));

const key = (configured: boolean) => ({ configured, masked: configured ? '••••1234' : null });
const settings = (openai: boolean, elevenlabs: boolean, folder: boolean) => ({
  keys: { openai: key(openai), elevenlabs: key(elevenlabs) },
  designsDir: folder ? '/d' : null, designsDirOk: folder, configDir: '/cfg', ready: openai && folder,
});
const design = (voz: boolean) => ({
  folder: 'uno', ok: true, errors: [], samples: [],
  info: { nombre: 'Estilo uno', descripcion: '', ancho: 1080, alto: 1920, tipos: ['video'], colores: [], video: { voz, musica: false } },
});
const seriesOptions = { min: 1, max: 10, formatos: ['animacion', 'imagen', 'mixto'], duracionS: 8, ancho: 1080, alto: 1920, voz: true, musica: false, numeracion: false };
const libre = {
  folder: '_libre', ok: true, errors: [], samples: [],
  info: {
    nombre: 'Diseño libre', descripcion: 'La IA propone el estilo.', ancho: 1080, alto: 1920, tipos: ['video', 'historia', 'carrusel'], colores: [],
    video: { voz: true, musica: false },
    series: { historia: seriesOptions, carrusel: { ...seriesOptions, min: 2, alto: 1350, voz: false } },
  },
};
const list = (...designs: unknown[]) => ({ designs, libre });
const project = (estado: string, extra: object = {}) => ({
  id: 'p1', creado: '2026-01-01T10:00:00Z', titulo: 'Mi vídeo', encargo: 'Un encargo', diseno: 'uno', duracionS: 20, voz: null,
  musica: false, subtitulos: false, adjuntos: [], producto: 'video', serie: null, piezas: [], rehacer: null, estado, progreso: 0.4, error: null, salidas: [], vista: [] as { n: number; file: string }[], libre: null as { nombre: string; colores: string[]; guardado: string | null } | null, ...extra,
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
afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllGlobals(); go.mockClear(); window.history.pushState({}, '', '/'); });

const ok = (json: unknown): Route => () => [200, json];

describe('guía de primer uso', () => {
  it('indica lo que falta y no deja crear', async () => {
    open('/', { 'GET /api/settings': ok(settings(false, false, false)) });
    expect(await screen.findByText(/la clave de OpenAI, la carpeta de diseños/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Empezar a crear/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('con todo puesto ofrece crear', async () => {
    open('/', {
      'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok(list(design(true))),
      'GET /api/projects': ok({ projects: [] }),
    });
    expect((await screen.findByRole('link', { name: /Empezar a crear/ })).getAttribute('href')).toBe('/crear');
  });
  it('/crear explica qué falta', async () => {
    open('/crear', { 'GET /api/settings': ok(settings(false, true, true)), 'GET /api/designs': ok(list(design(true))) });
    expect(await screen.findByText('Falta la clave de OpenAI.')).toBeTruthy();
    expect(screen.queryByLabelText('¿De qué trata?*')).toBeNull();
  });
});

describe('ElevenLabs opcional', () => {
  it('con solo OpenAI y la carpeta, la guía dice que todo está listo', async () => {
    open('/', { 'GET /api/settings': ok(settings(true, false, true)), 'GET /api/designs': ok(list()), 'GET /api/projects': ok({ projects: [] }) });
    expect(await screen.findByText('Ya puedes crear.')).toBeTruthy();
    expect(screen.queryByText(/Falta:/)).toBeNull();
  });
});

describe('sin diseños', () => {
  const empty = { 'GET /api/settings': ok(settings(true, false, true)), 'GET /api/designs': ok(list()), 'GET /api/projects': ok({ projects: [] }) };
  it('la guía no exige diseños y deja crear', async () => {
    open('/', empty);
    expect((await screen.findByRole('link', { name: /Empezar a crear/ })).getAttribute('href')).toBe('/crear');
    expect(screen.getByText(/Todavía no tienes diseños: no hace falta/)).toBeTruthy();
    expect(screen.queryByText(/un diseño en la carpeta/)).toBeNull();
  });
  it('crear con el diseño libre envía _libre', async () => {
    const calls = open('/crear', {
      ...empty, 'POST /api/projects': () => [201, project('borrador')], 'POST /api/projects/p1/generate': () => [202, project('en_cola')],
    });
    fireEvent.change(await screen.findByLabelText('¿De qué trata?*'), { target: { value: 'Un vídeo sobre surf' } });
    expect((screen.getByLabelText('Diseño') as HTMLSelectElement).value).toBe('_libre');
    expect(screen.getByText(/La IA propone colores, tipografía y composición/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Generar vídeo/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/videos/p1'));
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ diseno: '_libre', encargo: 'Un vídeo sobre surf' });
  });
  it('un proyecto libre ofrece guardar el estilo como diseño', async () => {
    const free = project('completado', { diseno: '_libre', libre: { nombre: 'Marea', colores: ['#fff', '#000', '#00f', '#0ff'], guardado: null } });
    const calls = open('/videos/p1', {
      'GET /api/projects/p1': ok(free), 'GET /api/designs': ok(list()), 'GET /api/settings': ok(settings(true, true, true)),
      'GET /api/projects/p1/video': ok({}),
      'POST /api/projects/p1/save-design': () => [200, { ...free, libre: { ...free.libre!, guardado: 'marea' } }],
    });
    const name = (await screen.findByLabelText('Guardar este estilo como diseño')) as HTMLInputElement;
    expect(name.value).toBe('Marea');
    fireEvent.click(screen.getByRole('button', { name: /Guardar como diseño/ }));
    await waitFor(() => expect(calls.find((c) => c.url.endsWith('/save-design'))!.body).toEqual({ nombre: 'Marea' }));
  });
});

describe('editor de diseños', () => {
  const ready = { 'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok(list()) };
  it('crea un diseño nuevo con lo escrito y vuelve a la lista', async () => {
    const calls = open('/disenos/nuevo', { ...ready, 'POST /api/designs': () => [201, { folder: 'mi-marca', ok: true, errors: [], samples: [] }] });
    fireEvent.change(await screen.findByLabelText('Nombre*'), { target: { value: 'Mi marca' } });
    fireEvent.change(screen.getByLabelText('Selector de acento'), { target: { value: '#aa3300' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar diseño/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/disenos'));
    const body = calls.find((c) => c.method === 'POST')!.body as { draft: Record<string, any> };
    expect(body.draft).toMatchObject({
      nombre: 'Mi marca', formato: '9:16', tipos: ['video', 'historia', 'carrusel'], incluidas: ['Figtree'],
      colores: { acento: '#aa3300' }, logo: { claro: null, modo: 'nunca' }, musica: null,
    });
  });
  it('pide un nombre y avisa si el texto no se lee', async () => {
    const calls = open('/disenos/nuevo', ready);
    await screen.findByLabelText('Nombre*');
    fireEvent.click(screen.getByRole('button', { name: /Guardar diseño/ }));
    expect(await screen.findByText('Pon un nombre.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    fireEvent.change(screen.getByLabelText('Texto'), { target: { value: '#f4f4f4' } });
    expect(await screen.findByText(/No se lee: el diseño no se podrá guardar/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Guardar diseño/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('describir con palabras rellena el editor', async () => {
    open('/disenos/nuevo', {
      ...ready,
      'POST /api/designs/suggest': () => [200, { draft: {
        nombre: 'Marea Viva', descripcion: 'Fresco', formato: '1:1', tipos: ['video'],
        colores: { fondo: '#f4fbfc', secundario: '#d9eef2', acento: '#0b6e8a', acento2: '#f2a541', texto: '#0d2a33' },
        tipografias: { titulos: 'Questrial', texto: 'Figtree' }, incluidas: ['Questrial', 'Figtree'], fuentes: [],
        estilo: { radio: 'pildora', boton: 'solido', corchetes: false, esquinasL: false, transicion: 'fundido' },
        logo: { nombre: '', claro: null, oscuro: null, modo: 'nunca', posicion: 'arriba_derecha' }, musica: null,
      } }],
    });
    fireEvent.change(await screen.findByLabelText('Cómo es tu estilo'), { target: { value: 'Una escuela de surf luminosa' } });
    fireEvent.click(screen.getByRole('button', { name: /Proponer estilo/ }));
    await waitFor(() => expect((screen.getByLabelText('Nombre*') as HTMLInputElement).value).toBe('Marea Viva'));
    expect((screen.getByLabelText('Títulos') as HTMLSelectElement).value).toBe('Questrial');
    expect((screen.getByLabelText('Formato') as HTMLSelectElement).value).toBe('1:1');
  });
});

describe('errores de la IA en el editor', () => {
  it('describir con palabras muestra el motivo, no un error genérico', async () => {
    open('/disenos/nuevo', {
      'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok(list()),
      'POST /api/designs/suggest': () => [502, { error: { code: 'PROVIDER', message: 'OpenAI: no queda saldo o cuota en tu cuenta. Revisa tu plan y facturación.' } }],
    });
    fireEvent.change(await screen.findByLabelText('Cómo es tu estilo'), { target: { value: 'Una escuela de surf luminosa' } });
    fireEvent.click(screen.getByRole('button', { name: /Proponer estilo/ }));
    expect(await screen.findByText(/no queda saldo o cuota/)).toBeTruthy();
  });
  it('la vista previa muestra el motivo del fallo', async () => {
    open('/disenos/nuevo', {
      'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok(list()),
      'POST /api/designs/preview': () => [502, { error: { code: 'PROVIDER', message: 'No se ha podido dibujar la vista previa. Inténtalo de nuevo.' } }],
    });
    fireEvent.click(await screen.findByRole('button', { name: /Ver con el motor/ }));
    expect(await screen.findByText(/No se ha podido dibujar la vista previa/)).toBeTruthy();
  });
});

describe('galería de diseños', () => {
  it('ofrece nuevo, duplicar y editar, y borra solo tras confirmar', async () => {
    const calls = open('/disenos', {
      'GET /api/designs': ok(list(design(true))), 'DELETE /api/designs/uno': ok({ ok: true }),
      'POST /api/designs/uno/duplicate': () => [201, design(true)],
    });
    expect((await screen.findByRole('link', { name: /Nuevo diseño/ })).getAttribute('href')).toBe('/disenos/nuevo');
    expect((await screen.findByRole('link', { name: 'Editar Estilo uno' })).getAttribute('href')).toBe('/disenos/editar?d=uno');
    fireEvent.click(screen.getByRole('button', { name: 'Duplicar Estilo uno' }));
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/duplicate'))).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Borrar Estilo uno' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: /Sí, borrar/ }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/designs/uno')).toBe(true));
  });
  it('sin diseños explica cómo empezar', async () => {
    open('/disenos', { 'GET /api/designs': ok(list()) });
    expect(await screen.findByText(/Todavía no tienes diseños/)).toBeTruthy();
  });
});

describe('crear', () => {
  const base = (voz: boolean) => ({
    'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok(list(design(voz))),
  });
  it('solo ofrece lo que el diseño admite y envía el encargo', async () => {
    const calls = open('/crear?diseno=uno', {
      ...base(false), 'POST /api/projects': () => [201, project('borrador')],
      'POST /api/projects/p1/generate': () => [202, project('en_cola')],
    });
    fireEvent.change(await screen.findByLabelText('¿De qué trata?*'), { target: { value: 'Un vídeo sobre pan' } });
    expect(screen.queryByLabelText('Con voz')).toBeNull();
    expect(screen.queryByLabelText('Música del diseño')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Generar vídeo/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/videos/p1'));
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      diseno: 'uno', encargo: 'Un vídeo sobre pan', duracionS: 20, voz: null, musica: false, subtitulos: false,
    });
  });
  it('si falla al generar borra el borrador y conserva lo escrito', async () => {
    const calls = open('/crear?diseno=uno', {
      ...base(false), 'POST /api/projects': () => [201, project('borrador')],
      'POST /api/projects/p1/generate': () => [409, { error: { code: 'NO_KEY', message: 'Falta la clave de OpenAI en Ajustes.' } }],
      'DELETE /api/projects/p1': ok({ ok: true }),
    });
    const brief = (await screen.findByLabelText('¿De qué trata?*')) as HTMLTextAreaElement;
    fireEvent.change(brief, { target: { value: 'Un vídeo sobre pan' } });
    fireEvent.click(screen.getByRole('button', { name: /Generar vídeo/ }));
    expect(await screen.findByText('Falta la clave de OpenAI en Ajustes.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
    expect(brief.value).toBe('Un vídeo sobre pan');
    expect(go).not.toHaveBeenCalled();
  });
  it('con voz exige elegirla antes de gastar nada', async () => {
    const calls = open('/crear', { ...base(true), 'GET /api/voices': ok({ voices: [{ id: 'voz_1', nombre: 'Ana' }] }) });
    fireEvent.change(await screen.findByLabelText('¿De qué trata?*'), { target: { value: 'Un vídeo sobre pan' } });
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
  it('voxel: enseña las escenas, rehace una y monta', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const review = project('revision', { vista: [{ n: 1, file: 'escena-01-v1.png' }, { n: 2, file: 'escena-02-v1.png' }] });
    const calls = open('/videos/p1', {
      'GET /api/projects/p1': ok(review),
      'GET /api/projects/p1/scenes/1/preview': ok({}),
      'GET /api/projects/p1/scenes/2/preview': ok({}),
      'POST /api/projects/p1/scenes/2/redo': () => [202, review],
      'POST /api/projects/p1/approve': () => [202, review],
    });
    fireEvent.change(await screen.findByLabelText('Qué cambiar en la escena 2 (opcional)'), { target: { value: 'Más grande' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer la escena 2' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/projects/p1/scenes/2/redo')?.body).toEqual({ instrucciones: 'Más grande' }));
    fireEvent.click(screen.getByRole('button', { name: /Montar el vídeo/ }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/projects/p1/approve')).toBe(true));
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
  const base = { 'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok(list(both)) };

  it('carrusel: límites del diseño, sin audio y cuerpo enviado', async () => {
    const calls = open('/crear?producto=carrusel', {
      ...base, 'POST /api/projects': () => [201, project('borrador')],
      'POST /api/projects/p1/generate': () => [202, project('en_cola')],
    });
    fireEvent.change(await screen.findByLabelText('¿De qué trata?*'), { target: { value: 'Cinco consejos' } });
    expect((screen.getByRole('radio', { name: /Vídeo/ }) as HTMLInputElement).disabled).toBe(false);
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
    expect((screen.getByLabelText('Número de piezas') as HTMLInputElement).value).toBe('3');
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

describe('voz por su ID', () => {
  const ID = '21m00Tcm4TlvDq8ikWAM';
  const base = {
    'GET /api/settings': ok(settings(true, true, true)), 'GET /api/designs': ok(list(design(true))),
    'GET /api/voices': ok({ voices: [] }),
    'POST /api/projects': (): [number, unknown] => [201, project('borrador')],
    'POST /api/projects/p1/generate': (): [number, unknown] => [202, project('en_cola')],
  };
  async function paste(routes: Record<string, Route>) {
    const calls = open('/crear', routes);
    fireEvent.change(await screen.findByLabelText('¿De qué trata?*'), { target: { value: 'Un vídeo sobre pan' } });
    fireEvent.click(screen.getByLabelText('Con voz'));
    fireEvent.click(screen.getByLabelText('[ Por ID de voz ]'));
    fireEvent.change(screen.getByLabelText('ID de voz de ElevenLabs*'), { target: { value: ` ${ID} ` } });
    return calls;
  }
  it('enseña el nombre y lo envía como cualquier voz', async () => {
    const calls = await paste({ ...base, [`GET /api/voices/${ID}`]: ok({ id: ID, nombre: 'Rachel', aviso: null }) });
    fireEvent.click(screen.getByRole('button', { name: 'Comprobar voz' }));
    expect(await screen.findByText('Voz: Rachel')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Generar vídeo/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('/videos/p1'));
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ voz: { id: ID } });
  });
  it('si la voz no sirve muestra el motivo y no crea nada', async () => {
    const calls = await paste({
      ...base, [`GET /api/voices/${ID}`]: () => [422, { error: { code: 'VOICE_NOT_FOUND', message: 'ElevenLabs no encuentra esa voz.' } }],
    });
    fireEvent.click(screen.getByRole('button', { name: /Generar vídeo/ }));
    expect(await screen.findByText('ElevenLabs no encuentra esa voz.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
});

describe('diseños en una subcarpeta', () => {
  it('lo dice y la usa con un clic', async () => {
    const calls = open('/disenos', {
      'GET /api/settings': ok(settings(true, true, true)),
      'GET /api/designs': ok({ ...list(), subcarpetas: [{ nombre: 'disenos', ruta: '/d/disenos', total: 3, enUso: false }] }),
      'PUT /api/settings/designs-dir': ok(settings(true, true, true)),
    });
    expect(await screen.findByText(/La subcarpeta «disenos\/» tiene 3 diseños/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Usar «disenos\/»/ }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ path: '/d/disenos', create: false }));
  });
});

describe('arreglos para la demo', () => {
  const ready = { 'GET /api/settings': ok(settings(true, true, true)), 'GET /api/projects': ok({ projects: [] }) };
  const overlay = { ...design(true), folder: 'capa', info: { ...design(true).info, nombre: 'Capa', video: { voz: true, musica: false, superposicion: true } } };

  it('Crear no propone un diseño que necesita vídeo de fondo', async () => {
    open('/crear', { ...ready, 'GET /api/designs': ok(list(overlay, design(true))) });
    expect(((await screen.findByLabelText('Diseño')) as HTMLSelectElement).value).toBe('uno');
  });
  it('si solo hay capas, propone el diseño libre', async () => {
    open('/crear', { ...ready, 'GET /api/designs': ok(list(overlay)) });
    expect(((await screen.findByLabelText('Diseño')) as HTMLSelectElement).value).toBe('_libre');
  });
  it('conserva lo escrito al salir y volver', async () => {
    const routes = { ...ready, 'GET /api/designs': ok(list(design(true))) };
    open('/crear', routes);
    fireEvent.change(await screen.findByLabelText('¿De qué trata?*'), { target: { value: 'Pan de masa madre' } });
    cleanup();
    open('/crear', routes);
    expect(((await screen.findByLabelText('¿De qué trata?*')) as HTMLTextAreaElement).value).toBe('Pan de masa madre');
  });
  it('«Editar y volver a crear» abre el formulario relleno', async () => {
    const failed = project('error', { error: 'x', encargo: 'Lo que pedí', duracionS: 33, voz: { id: 'voz_1' }, subtitulos: true });
    const routes = { ...ready, 'GET /api/designs': ok(list(design(true))), 'GET /api/projects/p1': ok(failed), 'GET /api/voices': ok({ voices: [{ id: 'voz_1', nombre: 'Ana' }] }) };
    open('/videos/p1', routes);
    expect((await screen.findByRole('link', { name: /Editar y volver a crear/ })).getAttribute('href')).toBe('/crear?desde=p1');
    cleanup();
    open('/crear?desde=p1', routes);
    expect(((await screen.findByLabelText('¿De qué trata?*')) as HTMLTextAreaElement).value).toBe('Lo que pedí');
    expect((screen.getByLabelText('Duración (segundos)') as HTMLInputElement).value).toBe('33');
    await screen.findByText('Ana');
    await waitFor(() => expect((screen.getByLabelText('Voz de tu cuenta*') as HTMLSelectElement).value).toBe('voz_1'));
  });
  it('quitar una clave pide confirmación', async () => {
    const calls = open('/ajustes', { ...ready, 'DELETE /api/settings/keys/openai': ok(settings(false, true, true)) });
    fireEvent.click((await screen.findAllByRole('button', { name: 'Quitar clave' }))[0]!);
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Sí, quitar' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });
  it('Ajustes no dice «Todo listo» si la clave falla', async () => {
    open('/ajustes', {
      ...ready,
      'GET /api/settings/keys/openai/check': ok({ ok: true, message: null }),
      'GET /api/settings/keys/elevenlabs/check': ok({ ok: false, message: 'ElevenLabs bloquea esta conexión.' }),
    });
    expect(await screen.findByText('Revisa tus claves.')).toBeTruthy();
    expect(screen.getByText('Guardada, pero falla')).toBeTruthy();
    expect(screen.getByText('ElevenLabs bloquea esta conexión.')).toBeTruthy();
    expect(screen.queryByText('Todo listo.')).toBeNull();
  });
  it('elegir un logo lo deja visible al inicio y al final', async () => {
    URL.createObjectURL ??= () => 'blob:x';
    URL.revokeObjectURL ??= () => {};
    open('/disenos/nuevo', { ...ready, 'GET /api/designs': ok(list()) });
    const mode = (await screen.findByLabelText('Cuándo se ve')) as HTMLSelectElement;
    expect(mode.value).toBe('nunca');
    fireEvent.change(screen.getByLabelText('Elegir logo para fondos claros'), { target: { files: [new File(['x'], 'logo.png', { type: 'image/png' })] } });
    expect(mode.value).toBe('inicio_final');
  });
});
