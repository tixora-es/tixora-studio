import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { keyCheckKey, useKeyCheck } from '../lib/key-check';
import { z } from '../lib/zod';
import { api, type Provider, type Settings } from '../lib/api';
import { Button, LinkButton } from './Button';

const schema = z.object({
  // El servidor limpia comillas y `NOMBRE=` antes de validar el formato.
  key: z.string().trim().min(12, 'La clave es demasiado corta.').max(600, 'La clave es demasiado larga.'),
});

interface Props {
  provider: Provider;
  label: string;
  status: Settings['keys'][Provider];
  /** La clave se ha guardado pero la prueba con el proveedor ha fallado. */
  onCheckFailed?: () => void;
}

export function KeyField({ provider, label, status, onCheckFailed }: Props) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, formState } = useForm({ resolver: zodResolver(schema), defaultValues: { key: '' } });
  const done = () => queryClient.invalidateQueries({ queryKey: ['settings'] });
  // gcTime 0: la clave escrita no se queda en la caché de mutaciones.
  const save = useMutation({ mutationFn: (key: string) => api.saveKey(provider, key), gcTime: 0, onSuccess: (saved) => { reset(); queryClient.setQueryData(keyCheckKey(provider), saved.check); if (saved.check?.ok === false) onCheckFailed?.(); return done(); } });
  const remove = useMutation({ mutationFn: () => api.deleteKey(provider), onSuccess: () => { save.reset(); setConfirming(false); queryClient.removeQueries({ queryKey: keyCheckKey(provider) }); return done(); } });
  const error = formState.errors.key?.message ?? save.error?.message ?? remove.error?.message;
  const id = `key-${provider}`;
  const { problem } = useKeyCheck(provider, status.configured);
  const [confirming, setConfirming] = useState(false);

  return (
    <form className="ct-fg st-key" noValidate onSubmit={handleSubmit(({ key }) => save.mutate(key))}>
      <label htmlFor={id} className="ct-label font-label">Clave de {label}</label>
      <p className="st-current">
        <span className={`sc-chip font-label text-sm ${problem ? 'chip-err' : status.configured ? '' : 'chip-off'}`}>
          [ {problem ? 'Guardada, pero falla' : status.configured ? 'Guardada' : 'Sin configurar'} ]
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
      {save.isSuccess && !error && (save.data.check?.ok === false
        ? <p role="alert" className="ct-err">Clave guardada, pero: {save.data.check.message}</p>
        : <p role="status" className="st-ok">Clave guardada.</p>)}
      {problem && !save.isSuccess && <p role="alert" className="ct-err">{problem}</p>}
      <div className="st-actions">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Guardando…' : 'Guardar clave'}</Button>
        {status.configured && <LinkButton aria-expanded={confirming} onClick={() => setConfirming(true)}>Quitar clave</LinkButton>}
      </div>
      {confirming && status.configured && (
        <div className="ed-confirm" role="alertdialog" aria-label={`Quitar la clave de ${label}`}>
          <p>¿Quitar la clave de {label}? Tendrás que volver a pegarla para usarla.</p>
          <div className="st-actions">
            <LinkButton disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending ? 'Quitando…' : 'Sí, quitar'}</LinkButton>
            <LinkButton onClick={() => setConfirming(false)}>Cancelar</LinkButton>
          </div>
        </div>
      )}
    </form>
  );
}
