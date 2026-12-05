import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import { RequestError } from '../lib/api';
import { reveal, revealReduced, stagger } from '../lib/motion';
import { LinkButton } from './Button';

/** Composición de /contacto: [ SECCIÓN ], título con esquina cian y, si hay `aside`, dos columnas. */
export function Page({ eyebrow, title, lead, aside, mainFirst, children }: {
  eyebrow: string; title: ReactNode; lead?: ReactNode; aside?: ReactNode; children?: ReactNode;
  /** En móvil, el contenido principal va antes que el lateral. */
  mainFirst?: boolean;
}) {
  const item = useReducedMotion() ? revealReduced : reveal;
  const heading = (
    <>
      <h1 id="page-title" className="ct-title">
        {title}
        <img src="/corner-cian.svg" alt="" aria-hidden="true" className="ct-corner" width={21} height={21} />
      </h1>
      {lead && <p className="ct-lead">{lead}</p>}
    </>
  );
  const two = aside !== undefined;
  return (
    <section className="ct ct-page" aria-labelledby="page-title">
      <motion.div variants={stagger(0.1)} initial="hidden" animate="show">
        <motion.p variants={item} className="ct-eyebrow font-label">[ {eyebrow} ]</motion.p>
        {two ? (
          <div className={`ct-grid ${mainFirst ? 'ct-main-first' : ''}`}>
            <motion.div variants={item} className="ct-left">{heading}{aside}</motion.div>
            <motion.div variants={item} className="ct-right">{children}</motion.div>
          </div>
        ) : (
          <motion.div variants={item}>
            <div className="pg-head">{heading}</div>
            {children}
          </motion.div>
        )}
      </motion.div>
    </section>
  );
}

export function ErrorBox({ title, error, children }: { title: string; error: unknown; children?: ReactNode }) {
  const stale = error instanceof RequestError && error.code === 'BAD_TOKEN';
  const message = typeof error === 'string' ? error : error instanceof Error ? error.message : 'Algo ha fallado.';
  return (
    <div role="alert" className="ct-submit-err">
      <p className="ct-submit-err-t">{title}</p>
      <p className="ct-submit-err-m">{message}</p>
      <div className="st-actions">
        {stale && <LinkButton onClick={() => window.location.reload()}>Recargar la página</LinkButton>}
        {children}
      </div>
    </div>
  );
}

export const Loading = () => <p role="status" className="ct-lead">Cargando…</p>;
