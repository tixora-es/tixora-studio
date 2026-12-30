import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';

const settings = {
  keys: { openai: { configured: true, masked: '••••1234' }, elevenlabs: { configured: false, masked: null } },
  designsDir: '/d', designsDirOk: true, configDir: '/tmp/cfg', ready: true,
};
const designs = [
  { folder: 'propio', ok: true, errors: [], samples: [], info: { nombre: 'Tu vídeo', descripcion: '', ancho: 1080, alto: 1920, tipos: ['video'], colores: ['#000'], video: { propio: true, voz: false, alfa: false } } },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.pushState({}, '', '/');
});

describe('Crear con tu vídeo', () => {
  it('pide el vídeo, explica los límites y no pide voz ni clave de ElevenLabs', async () => {
    document.head.innerHTML = '<meta name="studio-token" content="tok">';
    window.matchMedia ??= () => ({ matches: false, addEventListener() {}, addListener() {} }) as unknown as MediaQueryList;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(
      url.includes('/designs') ? { designs, libre: { folder: '_libre', ok: true, errors: [], samples: [], info: { ...designs[0]!.info, nombre: 'Libre', video: { propio: false, voz: true, alfa: false } } } } : url.includes('/projects') ? { projects: [] } : settings,
    ))));
    window.history.pushState({}, '', '/crear');
    render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
    const design = await screen.findByText(/Tu vídeo · con tu vídeo/);
    fireEvent.change(design.closest('select')!, { target: { value: 'propio' } });
    const file = await screen.findByLabelText('Elegir mi vídeo');
    expect((file as HTMLInputElement).type).toBe('file');
    expect(screen.getByText(/de 4 a 90 segundos/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Voz$/)).toBeNull();
    fireEvent.change(file, { target: { files: [new File(['x'], 'foto.avi')] } });
    expect(await screen.findByText(/«foto.avi»/)).toBeTruthy();
  });
});
