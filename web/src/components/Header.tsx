const LINKS = [
  { href: '/disenos', label: 'Diseños' },
  { href: '/ajustes', label: 'Ajustes' },
];

export function Header({ current }: { current: string }) {
  return (
    <header className="top">
      <div className="top-in frame">
        <a href="/" className="lockup">
          <img src="/logosimbolo.png" alt="" />
          <span className="lockup-word font-wordmark" style={{ letterSpacing: '-0.02em' }}>tixora</span>
          <span className="lockup-sub sc-chip">studio</span>
        </a>
        <nav aria-label="Principal" className="top-nav">
          {LINKS.map(({ href, label }) => (
            <a key={href} href={href} className="menu-link" aria-current={href === current ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
