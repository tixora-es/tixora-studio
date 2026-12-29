import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from '../lib/zod';
import { api, RequestError, type Settings } from '../lib/api';
import { Button, LinkButton } from './Button';
import { FolderExplorer } from './FolderExplorer';

const schema = z.object({ path: z.string().trim().min(1, 'Escribe la ruta de una carpeta.') });

export function DesignsFolder({ settings }: { settings: Settings }) {
  const queryClient = useQueryClient();
  const [exploring, setExploring] = useState(false);
  const { register, handleSubmit, setValue, getValues, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { path: settings.designsDir ?? '' },
  });
  // La carpeta también puede cambiar desde fuera del formulario (usar una subcarpeta).
  useEffect(() => setValue('path', settings.designsDir ?? ''), [settings.designsDir, setValue]);
  const save = useMutation({
    mutationFn: ({ path, create }: { path: string; create?: boolean }) => api.saveDesignsDir(path, create),
    onSuccess: (data) => {
      setValue('path', data.designsDir ?? '');
      for (const key of ['designs', 'projects']) void queryClient.invalidateQueries({ queryKey: [key] });
      return queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
  });
  const missing = save.error instanceof RequestError && save.error.code === 'NOT_FOUND';
  const error = formState.errors.path?.message ?? save.error?.message
    ?? (settings.designsDir && !settings.designsDirOk ? 'La carpeta guardada no está disponible.' : undefined);

  return (
    <>
      <form className="ct-fg" noValidate onSubmit={handleSubmit(({ path }) => save.mutate({ path }))}>
        <label htmlFor="designs-dir" className="ct-label font-label">Ruta de la carpeta</label>
        <input
          id="designs-dir" type="text" autoComplete="off" spellCheck={false} className="ct-field"
          placeholder="Ruta completa de la carpeta"
          aria-invalid={error ? true : undefined} aria-describedby={error ? 'designs-dir-err' : undefined}
          {...register('path', { onChange: () => save.reset() })}
        />
        {error && <p id="designs-dir-err" role="alert" className="ct-err">{error}</p>}
        {save.isSuccess && <p role="status" className="st-ok">Carpeta guardada.</p>}
        <div className="st-actions">
          <Button type="submit" disabled={save.isPending}>Guardar carpeta</Button>
          {missing && <LinkButton onClick={() => save.mutate({ path: getValues('path'), create: true })}>Crear carpeta y usarla</LinkButton>}
          <LinkButton aria-expanded={exploring} onClick={() => setExploring((v) => !v)}>Explorar carpetas</LinkButton>
        </div>
      </form>
      {exploring && (
        <FolderExplorer
          start={settings.designsDirOk ? settings.designsDir! : ''}
          onClose={() => setExploring(false)}
          onSelect={(path) => {
            setValue('path', path);
            setExploring(false);
            save.mutate({ path });
          }}
        />
      )}
    </>
  );
}
