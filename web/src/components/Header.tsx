export function Header() {
  return (
    <header className="top">
      <div className="top-in frame">
        <a href="/" className="lockup">
          <img src="/logosimbolo.png" alt="" />
          <span className="lockup-word font-wordmark" style={{ letterSpacing: '-0.02em' }}>tixora</span>
          <span className="lockup-sub sc-chip">studio</span>
        </a>
        <nav aria-label="Principal">
          <a href="/ajustes" className="menu-link" aria-current="page">Ajustes</a>
        </nav>
      </div>
    </header>
  );
}
