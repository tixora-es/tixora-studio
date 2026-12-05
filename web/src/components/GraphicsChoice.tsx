import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ErrorBox } from './Page';

export function GraphicsChoice({ value }: { value: 'software' | 'gpu' }) {
  const queryClient = useQueryClient();
  const save = useMutation({ mutationFn: api.setGraphics, onSuccess: () => queryClient.invalidateQueries({ queryKey: ['settings'] }) });
  return (
    <div className="ct-fg">
      <label htmlFor="gfx" className="ct-label font-label">Cómo se dibujan las escenas voxel</label>
      <select id="gfx" className="ct-input" value={value} disabled={save.isPending} onChange={(e) => save.mutate(e.target.value === 'gpu' ? 'gpu' : 'software')}>
        <option value="software">Sin tarjeta gráfica (funciona en cualquier equipo, más lento)</option>
        <option value="gpu">Con la tarjeta gráfica de este equipo</option>
      </select>
      <p className="st-help">Si el montaje falla o sale en negro con la tarjeta gráfica, vuelve a la primera opción.</p>
      {save.error && <ErrorBox title="No se ha podido guardar" error={save.error} />}
    </div>
  );
}
