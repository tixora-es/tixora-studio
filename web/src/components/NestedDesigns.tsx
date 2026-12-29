import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { LinkButton } from './Button';

/** La carpeta elegida no tiene diseños pero una subcarpeta sí: se dice y se ofrece usarla. */
export function NestedDesigns() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const designs = useQuery({ queryKey: ['designs'], queryFn: api.designs, enabled: settings.data?.designsDirOk === true });
  const use = useMutation({
    mutationFn: (path: string) => api.saveDesignsDir(path),
    onSuccess: () => Promise.all(['settings', 'designs', 'projects'].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  });
  const found = designs.data?.subcarpetas;
  if (!found?.length) return null;
  return (
    <div className="ct-diag">
      <p><strong>La carpeta elegida no tiene diseños propios.</strong></p>
      {found.map((sub) => (
        <div key={sub.ruta}>
          <p>
            La subcarpeta «{sub.nombre}/» tiene {sub.total === 1 ? '1 diseño' : `${sub.total} diseños`}
            {sub.enUso ? ' (ya se están mostrando desde ahí).' : '.'}
          </p>
          <div className="st-actions">
            <LinkButton disabled={use.isPending} onClick={() => use.mutate(sub.ruta)}>Usar «{sub.nombre}/» como carpeta de diseños</LinkButton>
          </div>
        </div>
      ))}
      {designs.data?.hayProyectos && (
        <p>Tus proyectos ya creados se quedan en la carpeta actual: al cambiar dejarán de verse hasta que vuelvas a ella.</p>
      )}
      {use.error && <p role="alert" className="ct-err">{use.error.message}</p>}
    </div>
  );
}
