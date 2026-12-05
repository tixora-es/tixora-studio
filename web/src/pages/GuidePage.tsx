import { useState, type ReactNode } from 'react';
import { ButtonLink } from '../components/Button';
import { DesignsFolder } from '../components/DesignsFolder';
import { KeyField } from '../components/KeyField';
import { ErrorBox, Loading, Page } from '../components/Page';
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
  const { settings, openai, elevenlabs, folderOk, videoDesigns, canCreate } = setup;
  const keysDone = openai && elevenlabs;
  const folderDone = folderOk && videoDesigns.length > 0;
  const missing = [
    !openai && 'la clave de OpenAI',
    !elevenlabs && 'la clave de ElevenLabs',
    !folderOk && 'la carpeta de diseños',
    folderOk && !setup.loading && videoDesigns.length === 0 && 'un diseño de vídeo en la carpeta',
  ].filter(Boolean);

  return (
    <Page
      eyebrow="PRIMEROS PASOS"
      title={<>Tres pasos<br />y a crear</>}
      lead="Todo se queda en tu equipo. Prepara el estudio una sola vez."
      aside={settings && !setup.loading ? (
        <p className="ct-diag" role="status">
          <strong>{missing.length ? 'Falta:' : 'Todo listo.'}</strong> {missing.length ? `${missing.join(', ')}.` : 'Ya puedes crear tu primer vídeo.'}
        </p>
      ) : null}
    >
      {setup.error && <ErrorBox title="No se ha podido comprobar el estudio" error={setup.error} />}
      {setup.loading && !setup.error && <Loading />}
      {settings && !setup.loading && (
        <ol className="gd">
          <Step n={1} title="Pon tus claves" done={keysDone} status={keysDone ? 'Hecho' : 'Pendiente'}>
            {keysDone && !checkFailed ? (
              <p className="st-help">OpenAI y ElevenLabs guardadas. <a className="ct-again" href="/ajustes">Cambiar en Ajustes</a></p>
            ) : (
              <>
                <p className="st-help">
                  OpenAI escribe el guion (platform.openai.com, apartado API keys). ElevenLabs pone la voz (elevenlabs.io, tu
                  perfil, API keys) y solo se usa en los vídeos con voz.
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
                ? <>{videoDesigns.length === 1 ? '1 diseño de vídeo' : `${videoDesigns.length} diseños de vídeo`} disponibles. <a className="ct-again" href="/disenos">Ver diseños</a></>
                : 'Es tu base de datos: guarda los estilos y todo lo que crees. Descomprime dentro tus diseños.'}
            </p>
            {folderOk && videoDesigns.length === 0 && (
              <ErrorBox title="No hay diseños de vídeo en esa carpeta" error="Descomprime en ella tus diseños (una carpeta por estilo, con su diseno.json).">
                <a className="ct-again" href="/disenos">Revisar los diseños</a>
              </ErrorBox>
            )}
            {!folderDone && <div className="ct-form"><DesignsFolder settings={settings} /></div>}
          </Step>
          <Step n={3} title="Crea tu vídeo" done={false} status={canCreate ? 'Disponible' : 'Bloqueado'}>
            <p className="st-help">Describe lo que quieres, elige un estilo y deja que el estudio lo monte.</p>
            <div className="st-actions">
              {canCreate
                ? <ButtonLink href="/crear">Crear un vídeo</ButtonLink>
                : <button type="button" className="ct-btn" disabled><span>[ Crear un vídeo ]</span></button>}
            </div>
            {canCreate && !elevenlabs && <p className="st-help">Sin la clave de ElevenLabs solo podrás crear vídeos sin voz.</p>}
          </Step>
        </ol>
      )}
    </Page>
  );
}
