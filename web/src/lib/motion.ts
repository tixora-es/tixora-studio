// Copiado de tixora.es (lib/motion.ts): mismas variantes de aparición.
import type { Variants } from 'framer-motion';

export const easeEditorial = [0.22, 1, 0.36, 1] as const;

export const reveal: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: easeEditorial } },
};
export const revealReduced: Variants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: 0 } } };
export const stagger = (step = 0.08): Variants => ({ hidden: {}, show: { transition: { staggerChildren: step } } });
