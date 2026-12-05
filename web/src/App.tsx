import { Header } from './components/Header';
import { SettingsPage } from './pages/SettingsPage';

// De momento Ajustes es la única pantalla; la galería y la creación añadirán rutas aquí.
export function App() {
  return (
    <>
      <Header />
      <main className="frame">
        <SettingsPage />
      </main>
    </>
  );
}
