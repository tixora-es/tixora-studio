import type { ProjectView } from '../lib/api';
import { isActive, STATE_LABEL } from '../lib/projects';

export function StateChip({ estado }: { estado: ProjectView['estado'] }) {
  const tone = estado === 'completado' || isActive({ estado }) ? '' : estado === 'error' ? 'chip-err' : 'chip-off';
  return <span className={`sc-chip font-label ${tone}`}>[ {STATE_LABEL[estado]} ]</span>;
}

export function Progress({ value, label }: { value: number; label: string }) {
  const percent = Math.round(value * 100);
  return (
    <div className="pr">
      <div className="pr-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <div className="pr-fill" style={{ width: `${percent}%` }} />
      </div>
      <span className="pr-n font-label">{percent} %</span>
    </div>
  );
}
