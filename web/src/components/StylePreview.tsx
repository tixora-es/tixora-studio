import type { CSSProperties } from 'react';
import { contrast } from '../../../server/src/contrast';
import type { Draft } from '../lib/api';

const RADIUS: Record<Draft['estilo']['radio'], string> = { cuadrado: '0', suave: '6px', redondeado: '14px', pildora: '999px' };
const ASPECT: Record<Draft['formato'], string> = { '9:16': '9 / 16', '4:5': '4 / 5', '1:1': '1 / 1', '16:9': '16 / 9', '21:9': '21 / 9' };

/**
 * Maqueta instantánea del estilo (colores, tipografías y formas) mientras se edita. No es el render del motor:
 * la vista previa real se pide aparte.
 */
export function StylePreview({ draft, logoUrl }: { draft: Draft; logoUrl?: string }) {
  const { colores: c, tipografias: t, estilo: s } = draft;
  const wide = draft.formato === '16:9' || draft.formato === '21:9';
  const font = (family: string) => `'${family.replace(/'/g, '')}', system-ui, sans-serif`;
  const onAccent = contrast('#ffffff', c.acento) >= contrast('#000000', c.acento) ? '#ffffff' : '#000000';
  const button: CSSProperties = {
    borderRadius: RADIUS[s.radio],
    ...(s.boton === 'contorno'
      ? { border: `2px solid ${c.acento}`, color: c.texto, background: 'transparent' }
      : s.boton === 'texto'
        ? { border: 0, color: c.texto, background: 'transparent', textDecoration: 'underline', padding: 0 }
        : { border: 0, color: onAccent, background: c.acento }),
  };
  const corner = (position: CSSProperties) => (
    <span aria-hidden="true" className="sp-l" style={{ borderColor: c.acento, ...position }} />
  );
  return (
    <figure
      className="sp"
      aria-label="Maqueta del estilo"
      style={{ aspectRatio: ASPECT[draft.formato], background: c.fondo, color: c.texto, fontFamily: font(t.texto) }}
    >
      {s.esquinasL && (
        <>
          {corner({ top: 10, left: 10, borderWidth: '2px 0 0 2px' })}
          {corner({ bottom: 10, right: 10, borderWidth: '0 2px 2px 0' })}
        </>
      )}
      <div className="sp-in" style={{ flexDirection: wide ? 'row' : 'column' }}>
        <div className="sp-main">
          <span className="sp-label" style={{ fontFamily: font(t.texto), color: c.texto }}>
            {s.corchetes ? '[ MUESTRA ]' : 'MUESTRA'}
          </span>
          <p className="sp-title" style={{ fontFamily: font(t.titulos), color: c.texto }}>
            Así se verá tu{' '}
            <mark style={{ background: c.acento2, color: c.texto, borderRadius: s.radio === 'cuadrado' ? 0 : 4 }}>diseño</mark>
          </p>
          <p className="sp-sub" style={{ fontFamily: font(t.texto) }}>Colores, tipografías y formas.</p>
        </div>
        <div className="sp-side">
          <div className="sp-card" style={{ background: c.secundario, borderRadius: RADIUS[s.radio] === '999px' ? 16 : RADIUS[s.radio] }}>
            <span style={{ fontFamily: font(t.titulos) }}>Tarjeta</span>
            <span className="sp-dot" style={{ background: c.acento2 }} />
          </div>
          <span className="sp-btn" style={{ ...button, fontFamily: font(t.texto) }}>
            {s.corchetes ? '[ Saber más ]' : 'Saber más'}{s.boton === 'flecha' ? ' →' : ''}
          </span>
        </div>
      </div>
      {logoUrl ? (
        <img className="sp-logo" src={logoUrl} alt="" />
      ) : (
        draft.logo.nombre && <span className="sp-logo sp-logo-t" style={{ fontFamily: font(t.titulos) }}>{draft.logo.nombre}</span>
      )}
    </figure>
  );
}
