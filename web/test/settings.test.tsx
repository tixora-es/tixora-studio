import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const settings = {
  keys: { openai: { configured: true, masked: '••••••••1234' }, elevenlabs: { configured: false, masked: null } },
  designsDir: null, designsDirOk: false, configDir: '/tmp/cfg', ready: false,
};

function setup() {
  document.head.innerHTML = '<meta name="studio-token" content="tok">';
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) =>
    init.method === 'PUT' && String(init.body).includes('/no-existe')
      ? new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'La carpeta no existe.' } }), { status: 404 })
      : new Response(JSON.stringify(settings)),
  );
  vi.stubGlobal('fetch', fetchMock);
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, addListener() {} }) as unknown as MediaQueryList;
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
  return fetchMock;
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Ajustes', () => {
  it('muestra claves enmascaradas, envía el token y vacía el campo al guardar', async () => {
    const fetchMock = setup();
    expect((await screen.findByTestId('masked-openai')).textContent).toBe('••••••••1234');
    const input = screen.getByLabelText('Clave de ElevenLabs') as HTMLInputElement;
    expect(input.type).toBe('password');
    fireEvent.change(input, { target: { value: 'xi-0123456789abcdef' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(input.value).toBe(''));
    const put = fetchMock.mock.calls.find(([, init]) => init.method === 'PUT')!;
    expect(put[0]).toBe('/api/settings/keys/elevenlabs');
    expect((put[1].headers as Record<string, string>)['x-studio-token']).toBe('tok');
  });
  it('ofrece crear la carpeta cuando no existe', async () => {
    setup();
    const input = await screen.findByLabelText('Ruta de la carpeta');
    fireEvent.change(input, { target: { value: '/no-existe' } });
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByText('Crear carpeta y usarla')).toBeTruthy();
  });
});

describe('Diseños', () => {
  it('enseña los válidos y explica los inválidos', async () => {
    window.history.pushState({}, '', '/disenos');
    window.matchMedia ??= () => ({ matches: false, addEventListener() {}, addListener() {} }) as unknown as MediaQueryList;
    const designs = [
      { folder: 'uno', ok: true, errors: [], samples: [], info: { nombre: 'Estilo uno', descripcion: '', ancho: 1080, alto: 1920, tipos: ['video'], colores: ['#fff'] } },
      { folder: 'dos', ok: false, errors: ['nombre: falta'], samples: [] },
    ];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ designs }))));
    render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
    expect(await screen.findByText('Estilo uno')).toBeTruthy();
    expect(screen.getByText('nombre: falta')).toBeTruthy();
    window.history.pushState({}, '', '/');
  });
});
