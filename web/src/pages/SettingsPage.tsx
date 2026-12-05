import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { DesignsFolder } from '../components/DesignsFolder';
import { KeyField } from '../components/KeyField';
import { LinkButton } from '../components/Button';
import { api } from '../lib/api';
import { reveal, revealReduced, stagger } from '../lib/motion';

export function SettingsPage() {
  const { data, error, refetch } = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const item = useReducedMotion() ? revealReduced : reveal;

  const summary = data && [
    { label: 'OpenAI', value: data.keys.openai.configured ? 'Clave guardada' : 'Falta la clave' },
    { label: 'ElevenLabs', value: data.keys.elevenlabs.configured ? 'Clave guardada' : 'Falta la clave' },
    { label: 'Diseños', value: data.designsDirOk ? 'Carpeta elegida' : 'Falta la carpeta' },
  ];

  return (
    <section className="ct" aria-labelledby="settings-title">
      <motion.div variants={stagger(0.1)} initial="hidden" animate="show">
        <motion.p variants={item} className="ct-eyebrow font-label">[ AJUSTES ]</motion.p>
        <div className="ct-grid">
          <motion.div variants={item} className="ct-left">
            <h1 id="settings-title" className="ct-title">
              Prepara tu<br />estudio
              <img src="/corner-cian.svg" alt="" aria-hidden="true" className="ct-corner" width={21} height={21} />
            </h1>
            <p className="ct-lead">Dos claves y una carpeta. No hace falta nada más.</p>
            {summary && (
              <>
                <p className="ct-direct font-label">ESTADO</p>
                <ul className="ct-table">
                  {summary.map(({ label, value }) => (
                    <li key={label}>
                      <div className="ct-row">
                        <span className="ct-row-l">{label}</span>
                        <span className="ct-row-v">{value}</span>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="ct-diag">
                  <strong>{data.ready ? 'Todo listo.' : 'Privado.'}</strong> Las claves se guardan solo en este equipo, en{' '}
                  <span className="break-all">{data.configDir}</span>
                </p>
              </>
            )}
          </motion.div>

          <motion.div variants={item} className="ct-right">
            {error && (
              <div role="alert" className="ct-submit-err">
                <p className="ct-submit-err-t">No se han podido cargar los ajustes</p>
                <p className="ct-submit-err-m">{error.message}</p>
                <LinkButton onClick={() => window.location.reload()}>Recargar la página</LinkButton>{' '}
                <LinkButton onClick={() => refetch()}>Reintentar</LinkButton>
              </div>
            )}
            {!data && !error && <p role="status" className="ct-lead">Cargando…</p>}
            {data && (
              <>
                <div className="st-block">
                  <h2 className="ct-form-title">Claves de API</h2>
                  <div className="ct-form">
                    <KeyField provider="openai" label="OpenAI" status={data.keys.openai} />
                    <KeyField provider="elevenlabs" label="ElevenLabs" status={data.keys.elevenlabs} />
                  </div>
                </div>
                <div className="st-block">
                  <h2 className="ct-form-title">Carpeta de diseños</h2>
                  <p className="st-help">Aquí viven tus estilos y proyectos. Usa una carpeta aparte; puede estar sincronizada.</p>
                  <div className="ct-form">
                    <DesignsFolder settings={data} />
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </div>
      </motion.div>
    </section>
  );
}
