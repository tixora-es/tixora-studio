// Lo que enseña la terminal en «Diseños»: igual que la app, mira `disenos/` y avisa si están en otra subcarpeta.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

const own = (dir) => {
  try {
    return readdirSync(dir).filter((name) => !/^[._$]/.test(name) && existsSync(path.join(dir, name, 'diseno.json'))).length;
  } catch {
    return 0;
  }
};

export function describeDesigns(dir) {
  const names = readdirSync(dir);
  const direct = own(dir);
  if (direct) return direct;
  const nested = names
    .filter((name) => !/^[._$]/.test(name))
    .map((name) => ({ name, total: own(path.join(dir, name)) }))
    .filter((n) => n.total);
  const used = nested.find((n) => n.name === 'disenos');
  if (used) return `${used.total} (en disenos/)`;
  return nested.length ? `0 (hay ${nested[0].total} en ${nested[0].name}/: elígela en la aplicación)` : 0;
}
