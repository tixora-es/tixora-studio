import { useQuery } from '@tanstack/react-query';
import { DesignsFolder } from '../components/DesignsFolder';
import { KeyField } from '../components/KeyField';
import { GraphicsChoice } from '../components/GraphicsChoice';
import { LinkButton } from '../components/Button';
import { api } from '../lib/api';
import { ErrorBox, Loading, Page } from '../components/Page';

export function SettingsPage() {
  const { data, error, refetch } = useQuery({ queryKey: ['settings'], queryFn: api.settings });

  const summary = data && [
    { label: 'OpenAI', value: data.keys.openai.configured ? 'Clave guardada' : 'Falta la clave' },
    { label: 'ElevenLabs', value: data.keys.elevenlabs.configured ? 'Clave guardada' : 'Falta la clave' },
    { label: 'Diseños', value: data.designsDirOk ? 'Carpeta elegida' : 'Falta la carpeta' },
  ];

  return (
    <Page
      eyebrow="AJUSTES"
      title={<>Prepara tu<br />estudio</>}
      lead="Dos claves y una carpeta. No hace falta nada más."
      aside={<>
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
      </>}
    >
      {error && (
        <ErrorBox title="No se han podido cargar los ajustes" error={error}>
          <LinkButton onClick={() => window.location.reload()}>Recargar la página</LinkButton>
          <LinkButton onClick={() => refetch()}>Reintentar</LinkButton>
        </ErrorBox>
      )}
      {!data && !error && <Loading />}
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
                <div className="st-block">
                  <h2 className="ct-form-title">Escenas 3D</h2>
                  <div className="ct-form">
                    <GraphicsChoice value={data.graficos} />
                  </div>
                </div>
              </>
            )}
    </Page>
  );
}
