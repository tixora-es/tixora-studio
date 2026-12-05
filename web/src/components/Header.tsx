import { useEffect, useState } from 'react';
import { Arrow } from './Arrow';

const LINKS = [
  { href: '/videos', label: 'Proyectos' },
  { href: '/disenos', label: 'Diseños' },
  { href: '/ajustes', label: 'Ajustes' },
];

export function Header({ current }: { current: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    // Con el menú abierto, el foco no se va a lo que queda tapado.
    const main = document.querySelector('main');
    main?.setAttribute('inert', '');
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', close);
    return () => {
      main?.removeAttribute('inert');
      window.removeEventListener('keydown', close);
    };
  }, [open]);
  const page = (href: string) => (href === current ? 'page' : undefined);

  return (
    <header className="top">
      <div className="top-in frame">
        <a href="/" className="lockup" aria-label="Tixora Studio: inicio">
          <img src="/logosimbolo.png" alt="" />
          <span className="lockup-word font-wordmark" style={{ letterSpacing: '-0.02em' }}>tixora</span>
          <span className="lockup-sub sc-chip">studio</span>
        </a>
        <nav aria-label="Principal" className={`top-nav ${open ? 'is-open' : ''}`} id="top-nav">
          {LINKS.map(({ href, label }) => (
            <a key={href} href={href} className="menu-link" aria-current={page(href)}>
              <span>{label}</span>
              <Arrow />
            </a>
          ))}
          <a href="/crear" className="nav-cta" aria-current={page('/crear')}>
            <span>Crear</span>
            <Arrow />
          </a>
        </nav>
        <button
          type="button" className={`burger ${open ? 'is-open' : ''}`} aria-expanded={open} aria-controls="top-nav"
          aria-label={open ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setOpen((v) => !v)}
        >
          <span /><span />
        </button>
      </div>
    </header>
  );
}
