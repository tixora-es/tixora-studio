import { useState, type ReactNode } from 'react';
import { ButtonLink } from '../components/Button';
import { DesignsFolder } from '../components/DesignsFolder';
import { KeyField } from '../components/KeyField';
import { NestedDesigns } from '../components/NestedDesigns';
import { ErrorBox, Loading, Page } from '../components/Page';
import { useKeyCheck } from '../lib/key-check';
import { useSetup } from '../lib/setup';

function Step({ n, title, done, status, children }: { n: number; title: string; done: boolean; status: string; children: ReactNode }) {
  return (
    <li className="gd-step">
      <div className="gd-head">
        <span className="sc-chip font-label gd-n">0{n}</span>
        <h2 className="ct-form-title">{title}</h2>
        <span className={`sc-chip font-label gd-state ${done ? '' : 'chip-off'}`}>[ {status} ]</span>
      </div>
      {children}
    </li>
  );
}

export function GuidePage() {
  const setup = useSetup();
  // Si una prueba de clave falla, el aviso no puede desaparecer al completarse el paso.
  const [checkFailed, setCheckFailed] = useState(false);
  const { settings, openai, elevenlabs, folderOk, usable, canCreate } = setup;
  // ElevenLabs es opcional: solo hace falta para las piezas con voz.
  const openaiCheck = useKeyCheck('openai', openai);
  const elevenCheck = useKeyCheck('elevenlabs', elevenlabs);
  const failing = [openaiCheck.problem && 'OpenAI', elevenCheck.problem && 'ElevenLabs'].filter(Boolean);
  const keysDone = openai && failing.length === 0;
  const keysSaved = openai && elevenlabs && failing.length === 0;
  const folderDone = folderOk;
  const missing = [
    !openai && 'la clave de OpenAI',
    !folderOk && 'la carpeta de diseños',
  ].filter(Boolean);

  return (
    <Page
      eyebrow="PRIMEROS PASOS"
      title={<>Tres pasos<br />y a crear</>}
      lead="Todo se queda en tu equipo. Prepara el estudio una sola vez."
      aside={settings && !setup.loading ? (
        <p className="ct-diag" role="status">
          <strong>{missing.length ? 'Falta:' : failing.length ? 'Revisa:' : 'Todo listo.'}</strong>{' '}
          {missing.length ? `${missing.join(', ')}.` : failing.length ? `la clave de ${failing.join(' y ')} no funciona.` : 'Ya puedes crear.'}
        </p>
      ) : null}
    >
      {setup.error && <ErrorBox title="No se ha podido comprobar el estudio" error={setup.error} />}
      {setup.loading && !setup.error && <Loading />}
      {settings && !setup.loading && (
        <ol className="gd">
          <Step n={1} title="Pon tus claves" done={keysDone} status={keysDone ? 'Hecho' : failing.length ? 'Revisar' : 'Pendiente'}>
            {keysSaved && !checkFailed ? (
              <p className="st-help">OpenAI y ElevenLabs guardadas. <a className="ct-again" href="/ajustes">Cambiar en Ajustes</a></p>
            ) : (
              <>
                <p className="st-help">
                  OpenAI escribe el guion (platform.openai.com, apartado API keys). ElevenLabs pone la voz (elevenlabs.io, tu
                  perfil, API keys) y es opcional: solo se usa en las piezas con voz.
                </p>
                <div className="ct-form">
                  <KeyField provider="openai" label="OpenAI" status={settings.keys.openai} onCheckFailed={() => setCheckFailed(true)} />
                  <KeyField provider="elevenlabs" label="ElevenLabs" status={settings.keys.elevenlabs} onCheckFailed={() => setCheckFailed(true)} />
                </div>
              </>
            )}
          </Step>
          <Step n={2} title="Elige la carpeta de diseños" done={folderDone} status={folderDone ? 'Hecho' : 'Pendiente'}>
            <p className="st-help">
              {folderDone
                ? <>{usable.length === 0 ? 'Todavía no tienes diseños: no hace falta.' : usable.length === 1 ? '1 diseño disponible.' : `${usable.length} diseños disponibles.`} <a className="ct-again" href="/disenos">{usable.length === 0 ? 'Crear un diseño' : 'Ver diseños'}</a></>
                : 'Es tu base de datos: guarda los estilos y todo lo que crees. Elige una carpeta aparte; puede estar vacía.'}
            </p>
            {folderDone && usable.length === 0 && (
              <p className="st-help">
                Puedes crear ya con el «diseño libre» (la IA propone el estilo), crear tus diseños en la app o descomprimir en la carpeta los que tengas.
              </p>
            )}
            {folderDone && <NestedDesigns />}
            {!folderDone && <div className="ct-form"><DesignsFolder settings={settings} /></div>}
          </Step>
          <Step n={3} title="Crea" done={false} status={canCreate ? 'Disponible' : 'Bloqueado'}>
            <p className="st-help">Vídeos, historias o carruseles: describe lo que quieres, elige un estilo (o deja que la IA lo proponga) y deja que el estudio lo monte.</p>
            <div className="st-actions">
              {canCreate
                ? <ButtonLink href="/crear">Empezar a crear</ButtonLink>
                : <button type="button" className="ct-btn" disabled><span>[ Empezar a crear ]</span></button>}
            </div>
            {canCreate && !elevenlabs && <p className="st-help">Sin la clave de ElevenLabs solo podrás crear sin voz.</p>}
          </Step>
        </ol>
      )}
    </Page>
  );
}
