import type { ProjectView } from '../lib/api';
import { isActive, stateLabel } from '../lib/projects';

export function StateChip({ estado, original }: { estado: ProjectView['estado']; original?: ProjectView['original'] }) {
  const tone = estado === 'completado' || isActive({ estado }) ? '' : estado === 'error' ? 'chip-err' : 'chip-off';
  return <span className={`sc-chip font-label ${tone}`}>[ {stateLabel({ estado, original })} ]</span>;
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
