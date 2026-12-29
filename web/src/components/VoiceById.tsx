import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { api } from '../lib/api';
import { LinkButton } from './Button';

export const voiceQuery = (id: string) => ({ queryKey: ['voice', id], queryFn: () => api.checkVoice(id), retry: false, staleTime: 60_000 });

/** Voz por su ID: se comprueba al salir del campo, con Intro o con el botón, y enseña el nombre o el motivo. */
export function VoiceById({ value, invalid, field }: { value: string; invalid: boolean; field: UseFormRegisterReturn }) {
  const typed = value.trim();
  const [asked, setAsked] = useState('');
  // Solo vale el resultado del ID que está escrito ahora.
  const check = useQuery({ ...voiceQuery(typed), enabled: typed !== '' && typed === asked });
  const ask = () => {
    if (typed === asked && check.error) void check.refetch();
    setAsked(typed);
  };
  return (
    <>
      <input
        id="f-vozManual" type="text" autoComplete="off" spellCheck={false} className="ct-field" maxLength={80}
        placeholder="Por ejemplo: 21m00Tcm4TlvDq8ikWAM" aria-invalid={invalid || check.error ? true : undefined}
        {...field}
        onBlur={(e) => {
          void field.onBlur(e);
          ask();
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          ask();
        }}
      />
      <div className="st-actions">
        <LinkButton disabled={!typed || check.isFetching} onClick={ask}>Comprobar voz</LinkButton>
      </div>
      {check.isFetching && <p role="status" className="cr-note">Comprobando la voz…</p>}
      {!check.isFetching && check.error && <p role="alert" className="ct-err">{check.error.message}</p>}
      {!check.isFetching && !check.error && check.data && (
        <>
          {check.data.nombre !== null && <p role="status" className="st-ok">Voz: {check.data.nombre}</p>}
          {check.data.aviso && <p role="status" className="cr-note">{check.data.aviso}{check.data.nombre === null && ' Puedes usarla igualmente.'}</p>}
        </>
      )}
    </>
  );
}
