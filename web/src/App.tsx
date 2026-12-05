import { Header } from './components/Header';
import { DesignsPage } from './pages/DesignsPage';
import { SettingsPage } from './pages/SettingsPage';

// Navegación por carga de página: el servidor sirve la misma web en cada ruta.
export function App() {
  const designs = window.location.pathname === '/disenos';
  return (
    <>
      <Header current={designs ? '/disenos' : '/ajustes'} />
      <main className="frame">
        {designs ? <DesignsPage /> : <SettingsPage />}
      </main>
    </>
  );
}
