import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from '../lib/zod';
import { api, type Provider, type Settings } from '../lib/api';
import { Button, LinkButton } from './Button';

const schema = z.object({
  key: z.string().trim().min(12, 'La clave es demasiado corta.').max(512, 'La clave es demasiado larga.')
    .regex(/^\S*$/, 'La clave no puede tener espacios.'),
});

export function KeyField({ provider, label, status }: { provider: Provider; label: string; status: Settings['keys'][Provider] }) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { key: '' } });
  const done = () => queryClient.invalidateQueries({ queryKey: ['settings'] });
  // gcTime 0: la clave escrita no se queda en la caché de mutaciones.
  const save = useMutation({ mutationFn: (key: string) => api.saveKey(provider, key), gcTime: 0, onSuccess: () => { reset(); return done(); } });
  const remove = useMutation({ mutationFn: () => api.deleteKey(provider), onSuccess: () => { save.reset(); return done(); } });
  const error = formState.errors.key?.message ?? save.error?.message ?? remove.error?.message;
  const id = `key-${provider}`;

  return (
    <form className="ct-fg st-key" noValidate onSubmit={handleSubmit(({ key }) => save.mutate(key))}>
      <label htmlFor={id} className="ct-label font-label">Clave de {label}</label>
      <p className="st-current">
        <span className={`sc-chip font-label text-sm ${status.configured ? '' : 'chip-off'}`}>
          [ {status.configured ? 'Guardada' : 'Sin configurar'} ]
        </span>
        {status.masked && <span data-testid={`masked-${provider}`}>{status.masked}</span>}
      </p>
      <input
        id={id} type="password" autoComplete="off" spellCheck={false} className="ct-field"
        placeholder={status.configured ? 'Pega una clave nueva para sustituirla' : 'Pega aquí tu clave'}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined}
        {...register('key')}
      />
      {error && <p id={`${id}-err`} role="alert" className="ct-err">{error}</p>}
      {save.isSuccess && !error && <p role="status" className="st-ok">Clave guardada.</p>}
      <div className="st-actions">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar clave'}</Button>
        {status.configured && <LinkButton onClick={() => remove.mutate()} disabled={remove.isPending}>Quitar clave</LinkButton>}
      </div>
    </form>
  );
}
