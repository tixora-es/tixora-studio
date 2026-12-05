import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Header } from './components/Header';
import { api } from './lib/api';
import { useSetup } from './lib/setup';
import { DesignEditorPage } from './pages/DesignEditorPage';
import { CreatePage } from './pages/CreatePage';
import { DesignsPage } from './pages/DesignsPage';
import { GuidePage } from './pages/GuidePage';
import { SettingsPage } from './pages/SettingsPage';
import { VideoPage } from './pages/VideoPage';
import { VideosPage } from './pages/VideosPage';

/** Primera apertura: la guía. Con todo puesto y algún vídeo hecho, el historial. */
function HomePage() {
  const { canCreate, elevenlabs } = useSetup();
  const complete = canCreate && elevenlabs;
  const { data } = useQuery({ queryKey: ['projects'], queryFn: api.projects, enabled: complete });
  return complete && data && data.projects.length > 0 ? <VideosPage /> : <GuidePage />;
}

// Navegación por carga de página: el servidor sirve la misma web en cada ruta.
export function App() {
  const path = window.location.pathname;
  const video = /^\/videos\/([^/]+)$/.exec(path);
  const page =
    path === '/ajustes' ? <SettingsPage />
    : path === '/disenos' ? <DesignsPage />
    : path === '/disenos/nuevo' ? <DesignEditorPage />
    : path === '/disenos/editar' ? <DesignEditorPage folder={new URLSearchParams(window.location.search).get('d') ?? ''} />
    : path === '/crear' ? <CreatePage />
    : path === '/videos' ? <VideosPage />
    : video ? <VideoPage id={video[1]!} />
    : <HomePage />;
  const title = { '/ajustes': 'Ajustes', '/disenos': 'Diseños', '/disenos/nuevo': 'Nuevo diseño', '/disenos/editar': 'Editar diseño', '/crear': 'Crear', '/videos': 'Proyectos' }[path];
  useEffect(() => {
    if (title) document.title = `${title} · Tixora Studio`;
  }, [title]);
  return (
    <>
      <a className="skip" href="#contenido">Saltar al contenido</a>
      <Header current={video ? '/videos' : path.startsWith('/disenos') ? '/disenos' : path} />
      <main id="contenido" tabIndex={-1} className="frame">{page}</main>
    </>
  );
}
