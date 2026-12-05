import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useObjectUrl } from '../lib/object-url';

export function Sample({ folder, path, alt }: { folder: string; path: string; alt: string }) {
  // gcTime 0 + sin staleTime: si cambia el fichero, se vuelve a leer.
  const { data } = useQuery({ queryKey: ['design-image', folder, path], queryFn: () => api.designImage(folder, path), gcTime: 0 });
  const url = useObjectUrl(data);
  return <div className="ds-shot">{url && <img src={url} alt={alt} />}</div>;
}
