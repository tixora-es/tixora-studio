import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';

/** Botón principal de formulario de tixora.es (.ct-btn: cápsula azul y flecha en cuadrado blanco). */
export function Button({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button type="button" className="ct-btn" {...rest}>
      <span>[ {children} ]</span>
      <span className="ct-btn-box" aria-hidden="true">
        <img src="/flecha-contactar.svg" alt="" width={21} height={20} />
      </span>
    </button>
  );
}

/** Acción secundaria: enlace subrayado de la web (.ct-again). */
export function LinkButton({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) {
  return (
    <button type="button" className="ct-again" {...rest}>
      {children}
    </button>
  );
}

/** Mismo botón principal cuando la acción es ir a otra pantalla. */
export function ButtonLink({ children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode }) {
  return (
    <a className="ct-btn" {...rest}>
      <span>[ {children} ]</span>
      <span className="ct-btn-box" aria-hidden="true">
        <img src="/flecha-contactar.svg" alt="" width={21} height={20} />
      </span>
    </a>
  );
}
