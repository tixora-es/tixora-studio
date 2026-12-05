import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';
import { Button, LinkButton } from './Button';

export function FolderExplorer({ start, onSelect, onClose }: { start: string; onSelect: (path: string) => void; onClose: () => void }) {
  const [path, setPath] = useState(start);
  const { data, error, isFetching } = useQuery({ queryKey: ['folders', path], queryFn: () => api.folders(path), gcTime: 0 });

  return (
    <div className="fx" role="region" aria-label="Explorador de carpetas">
      {error && <p role="alert" className="ct-err">{error.message}</p>}
      {data && <p className="fx-path font-label">{data.path}</p>}
      <div className="st-actions">
        <LinkButton disabled={!data?.parent} onClick={() => data?.parent && setPath(data.parent)}>Subir un nivel</LinkButton>
        <LinkButton onClick={() => setPath('')}>Mi carpeta personal</LinkButton>
        {data && data.roots.length > 1 && data.roots.map((root) => (
          <LinkButton key={root} onClick={() => setPath(root)}>{root}</LinkButton>
        ))}
      </div>
      <ul className="ct-table" aria-busy={isFetching}>
        {data?.folders.map((folder) => (
          <li key={folder.path}>
            <button type="button" className="ct-row fx-item" onClick={() => setPath(folder.path)}>
              <span>{folder.name}</span>
              <span className="ct-row-l" aria-hidden="true">→</span>
            </button>
          </li>
        ))}
        {data && data.folders.length === 0 && <li><p className="ct-row">No hay subcarpetas.</p></li>}
      </ul>
      {data?.truncated && <p className="st-help">Hay demasiadas carpetas para mostrarlas todas: escribe la ruta a mano.</p>}
      <div className="st-actions">
        <Button disabled={!data} onClick={() => data && onSelect(data.path)}>Usar esta carpeta</Button>
        <LinkButton onClick={onClose}>Cancelar</LinkButton>
      </div>
    </div>
  );
}
