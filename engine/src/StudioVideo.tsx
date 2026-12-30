import React from "react";
import { AbsoluteFill, Freeze, Loop, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { FinalBloque, InicioBloque } from "./components/flujo";
import { Adornos, franjaDe } from "./kit/adornos";
import { Ambiente } from "./kit/ambiente";
import { CicloProvider, useCiclo, useSalida } from "./kit/ciclo";
import { ambienteDe } from "./kit/estilo";
import { REGISTRO } from "./components/registry";
import { Auditor } from "./kit/auditor";
import { AudioLayer } from "./kit/audio";
import { Camara, DesenfoqueMovimiento, Particulas, SimboloGiratorio, camaraDe } from "./kit/efectos";
import { LogoLayer } from "./kit/logo";
import { MediosBajo, MediosSobre, planDeMedios } from "./kit/medios-escena";
import { SerieLayer } from "./kit/serie";
import { Subtitulos } from "./kit/subtitulos";
import { VideoPropio } from "./propio/VideoPropio";
import { AreaOverride, SceneProvider, ThemeProvider, sceneValue, useTheme } from "./kit/theme";
import { Direccion, EasingTransicion, EstiloTransicion, TipoTransicion, estiloEntrada, estiloSalida } from "./kit/transiciones";
import { Escena, VideoSpec, duracionDeEscenas, fronteras, parsePropsDe, parseSpecOrThrow, tipoTransicionEfectivo, areaContenido, MAQUETAS } from "./spec";

const OtrosEfectos: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const { tema, transparente, canvas } = useTheme();
  if (transparente) return null; // sin overlays opacos en salida con alfa
  const fx = tema.otrosEfectos;
  return (
    <>
      {fx.includes("simbolo_giratorio") && <SimboloGiratorio spec={spec} />}
      {fx.includes("particulas") && <Particulas />}
      {fx.includes("vineta") && <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.38) 100%)", pointerEvents: "none" }} />}
      {fx.includes("grano") && (
        <AbsoluteFill style={{ opacity: 0.07, mixBlendMode: "multiply", pointerEvents: "none" }}>
          <svg width={canvas.w} height={canvas.h}>
            <filter id="studio-grain"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /></filter>
            <rect width="100%" height="100%" filter="url(#studio-grain)" />
          </svg>
        </AbsoluteFill>
      )}
    </>
  );
};

interface TrInfo {
  tipo: TipoTransicion;
  easing: EasingTransicion;
  direccion: Direccion;
  /** Frames de solape (duración efectiva de la transición). */
  ovF: number;
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Contenido de una escena (sin Sequence): fondo, medios, componente y transiciones de entrada/salida. */
const SceneBody: React.FC<{ spec: VideoSpec; escena: Escena; durF: number; entra: TrInfo | null; sale: TrInfo | null; fija: boolean }> = ({ spec, escena, durF, entra, sale, fija }) => {
  const th = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const def = REGISTRO[escena.componente];
  const parsed = parsePropsDe(escena.componente, escena.props);
  if (!def || !parsed.ok) throw new Error(`Escena «${escena.id}»: ${parsed.ok ? "componente desconocido" : parsed.errors.join("; ")}`);
  const plan = planDeMedios(escena, def.categoria === "medios", th.canvas);
  const sv = sceneValue(escena, th.tema, th.transparente, durF / fps, plan.sobreFoto);
  const C = def.component;
  // Sobre un vídeo de fondo las escenas no pintan fondo propio.
  if (spec.fondoVideo) sv.bg = null;
  const { w, h } = th.canvas;
  const salida = useSalida(escena.desdeS);
  const ciclo = useCiclo();
  const noche = (parsed.props as { noche?: unknown }).noche === true;
  const ambiente = noche ? "noche" : ambienteDe(th.tema);
  // El fondo animado solo sustituye al fondo base: una escena con color propio lo conserva.
  const animado = !th.transparente && sv.bg !== null && ambiente !== "ninguno" && (noche || escena.fondo === "fondo");
  // Los remates reservan su franja: el contenido termina antes.
  // Carriles reservados para todas las escenas: ni el logo de esquina ni los subtítulos de arriba pisan el contenido.
  const libre = plan.textoArea ?? th.canvas.area;
  const desde = Math.max(libre.y, th.canvas.area.y + th.bandaLogo, th.subtitulosBottom ?? 0);
  const hasta = Math.min(libre.y + libre.h, th.canvas.area.y + th.canvas.area.h - th.bandaLogoAbajo);
  let area = areaContenido({ ...libre, y: desde, h: hasta - desde }, th.subtitulosTop, parsed.props.esEjemplo ? th.ts(24) : 0);
  if (escena.adornos && (escena.adornos.boton || escena.adornos.pista)) {
    const franja = franjaDe(spec, h - th.canvas.safe.bottom - 40 * th.canvas.u, th.canvas.u);
    area = { ...area, h: Math.min(area.h, franja.y - 20 * th.canvas.u - area.y) };
  }
  // Las maquetas desvanecen sus propias partes; el resto de componentes se va entero antes de repetir el bucle.
  const maqueta = [...MAQUETAS.map((m) => m.id), "panorama", "objeto3d"].includes(escena.componente);

  let inE: EstiloTransicion = { wrap: {} };
  let outE: EstiloTransicion = { wrap: {} };
  if (entra && frame < entra.ovF) {
    // «cortina» necesita el fondo de la escena que entra: sin fondo cae a fundido
    const tipo = sv.bg === null && entra.tipo === "cortina" ? "fundido" : tipoTransicionEfectivo(entra.tipo, th.transparente);
    inE = estiloEntrada(tipo, entra.easing, clamp01(frame / entra.ovF), { w, h, frame, transparente: th.transparente, direccion: entra.direccion });
  }
  if (sale && frame >= durF - sale.ovF) {
    outE = estiloSalida(tipoTransicionEfectivo(sale.tipo, th.transparente), sale.easing, clamp01((frame - (durF - sale.ovF)) / sale.ovF), { w, h, frame, transparente: th.transparente, direccion: sale.direccion });
  }
  const abs: React.CSSProperties = { position: "absolute", inset: 0 };
  const contenido = (
    <>
      <MediosBajo plan={plan} />
      <AreaOverride area={area}>
        <div style={{ ...abs, opacity: maqueta ? 1 : salida }}>
          <C {...parsed.props} />
        </div>
      </AreaOverride>
      <MediosSobre plan={plan} />
      {escena.adornos && <Adornos spec={spec} adornos={escena.adornos} durS={durF / fps} desdeS={escena.desdeS} fija={fija} />}
    </>
  );
  const cuerpo = (
    <SceneProvider value={sv}>
      <div style={{ ...abs, ...inE.wrap }}>
        <div style={{ ...abs, ...outE.wrap }}>
          <Camara
            modo={camaraDe(th.tema.otrosEfectos)}
            durF={durF}
            fondo={
              sv.bg ? (
                <div style={{ ...abs, background: sv.bg, ...inE.bg, ...outE.bg }}>
                  {animado && <Ambiente tipo={ambiente as "luces" | "cielo" | "noche"} desdeS={escena.desdeS} periodoS={spec.bucle?.periodoS ?? 10} />}
                </div>
              ) : null
            }
            contenido={contenido}
            contenidoStyle={{ ...inE.content, ...outE.content }}
          />
        </div>
      </div>
    </SceneProvider>
  );
  // Las piezas de la escena saben cuánto queda de la vuelta aunque la escena no empiece en 0.
  return ciclo ? <CicloProvider value={{ periodoS: ciclo.periodoS, desdeS: escena.desdeS }}>{cuerpo}</CicloProvider> : cuerpo;
};

const SceneShell: React.FC<{ spec: VideoSpec; escena: Escena; fromF: number; durF: number; entra: TrInfo | null; sale: TrInfo | null }> = ({ spec, escena, fromF, durF, entra, sale }) => (
  <Sequence from={fromF} durationInFrames={durF} name={`${escena.id} · ${escena.componente}`}>
    <SceneBody spec={spec} escena={escena} durF={durF} entra={entra} sale={sale} fija={false} />
  </Sequence>
);

/** Último fotograma fijo. Va fuera de una `Sequence` corta: `Freeze` limita el fotograma a la duración de la que lo contiene. */
const Quieto: React.FC<{ desde: number; dura: number; frame: number; children: React.ReactNode }> = ({ desde, dura, frame, children }) => {
  const actual = useCurrentFrame();
  return actual >= desde && actual < desde + dura ? <Freeze frame={frame}>{children}</Freeze> : null;
};

/** Fundido a negro/blanco de los últimos 0,8 s (o a transparente si la salida es con alfa). */
const FundidoFinal: React.FC<{ spec: VideoSpec }> = ({ spec }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const frame = useCurrentFrame();
  const k = clamp01((frame - (durationInFrames - Math.round(0.8 * fps))) / Math.round(0.8 * fps));
  if (!spec.final.fundidoFinal || spec.transparente || k <= 0) return null;
  return <AbsoluteFill style={{ background: spec.final.fundidoColor === "blanco" ? "#ffffff" : "#000000", opacity: k, pointerEvents: "none" }} />;
};

const FondoVideo: React.FC<{ fondo: NonNullable<VideoSpec["fondoVideo"]> }> = ({ fondo }) => {
  const { fps } = useVideoConfig();
  const video = <OffthreadVideo src={fondo.src} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />;
  return <AbsoluteFill>{fondo.duracionS ? <Loop durationInFrames={Math.max(1, Math.floor(fondo.duracionS * fps))}>{video}</Loop> : video}</AbsoluteFill>;
};

/** `sinAudio` (solo miniaturas/stills): no monta las pistas de audio; un fotograma no las necesita y una URL de audio inalcanzable abortaría el still. */
export const StudioVideo: React.FC<{ spec: unknown; sinAudio?: boolean; auditar?: "medir" | "fondo" }> = ({ spec: raw, sinAudio, auditar }) => {
  // Se re-valida para aplicar valores por defecto (igual que calculateMetadata).
  const spec: VideoSpec = parseSpecOrThrow(raw);
  const { fps } = spec.formato;
  if (spec.propio) {
    return (
      <ThemeProvider spec={spec}>
        <VideoPropio spec={spec} propio={spec.propio} />
        {!sinAudio && <AudioLayer spec={spec} />}
        {auditar && <Auditor spec={spec} modo={auditar} />}
      </ThemeProvider>
    );
  }
  const escenas = [...spec.escenas].sort((a, b) => a.desdeS - b.desdeS);
  const fr = fronteras(escenas, spec.transicion);
  const info = (i: number): TrInfo | null => {
    const f = fr.find((x) => x.indice === i);
    if (!f || !f.efectiva) return null;
    return { tipo: f.transicion.tipo, easing: f.transicion.easing, direccion: f.transicion.direccion, ovF: Math.max(1, Math.round(f.solapeS * fps)) };
  };
  const fin = duracionDeEscenas(escenas).finS;
  const finF = Math.round(fin * fps);
  const f = spec.final;
  const bloque = f.tipo === "cta" || f.tipo === "logo_url" || f.tipo === "resumen";
  const animF = bloque ? Math.round(f.duracionS * fps) : 0;
  const holdF = Math.round(f.estaticoS * fps);
  const ultima = escenas.reduce((m, e) => (e.hastaS >= m.hastaS ? e : m), escenas[0]);
  const ultimaDurF = Math.max(1, Math.round(ultima.hastaS * fps) - Math.round(ultima.desdeS * fps));
  const todo = (
    <>
      <DesenfoqueMovimiento on={spec.tema.otrosEfectos.includes("desenfoque_movimiento")}>
      {/* En bucle, cada vuelta repite exactamente los mismos fotogramas. */}
      {Array.from({ length: spec.bucle?.repeticiones ?? 1 }, (_, vuelta) => {
        const todas = escenas.map((e, i) => {
          const fromF = Math.round(e.desdeS * fps);
          const endF = Math.round(e.hastaS * fps);
          return <SceneShell key={e.id} spec={spec} escena={e} fromF={fromF} durF={Math.max(1, endF - fromF)} entra={info(i)} sale={info(i + 1)} />;
        });
        if (!spec.bucle) return <React.Fragment key={vuelta}>{todas}</React.Fragment>;
        const periodF = Math.round(spec.bucle.periodoS * fps);
        return (
          <Sequence key={vuelta} from={vuelta * periodF} durationInFrames={periodF} name={`bucle ${vuelta + 1}`}>
            <CicloProvider value={{ periodoS: spec.bucle.periodoS }}>{todas}</CicloProvider>
          </Sequence>
        );
      })}
      {bloque && (
        <Sequence from={finF} durationInFrames={Math.max(1, animF + holdF)} name={`final · ${f.tipo}`}>
          <FinalBloque spec={spec} />
        </Sequence>
      )}
      {!bloque && holdF > 0 && (
        <Quieto desde={finF} dura={holdF} frame={ultimaDurF - 1}>
          <SceneBody spec={spec} escena={ultima} durF={ultimaDurF} entra={null} sale={null} fija />
        </Quieto>
      )}
      {spec.inicio.tipo !== "ninguno" && (
        <Sequence from={0} durationInFrames={Math.max(1, Math.round(spec.inicio.duracionS * fps))} name={`inicio · ${spec.inicio.tipo}`}>
          <InicioBloque spec={spec} />
        </Sequence>
      )}
      </DesenfoqueMovimiento>
      <OtrosEfectos spec={spec} />
      {spec.tema.otrosEfectos.includes("banda_lectura") && !spec.transparente && (
        <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 52%, rgba(0,0,0,0.6) 74%, rgba(0,0,0,0.25) 100%)", pointerEvents: "none" }} />
      )}
      <Subtitulos spec={spec} />
      <LogoLayer spec={spec} />
      <SerieLayer spec={spec} />
    </>
  );
  return (
    <ThemeProvider spec={spec}>
      <AbsoluteFill style={{ background: spec.transparente ? "transparent" : spec.tema.colores.fondo }}>
        {spec.fondoVideo && !spec.transparente && <FondoVideo fondo={spec.fondoVideo} />}
        {/* Velo del color de fondo: el texto se lee sobre cualquier vídeo. */}
        {spec.fondoVideo && !spec.transparente && <AbsoluteFill style={{ background: spec.tema.colores.fondo, opacity: 0.55 }} />}
        {todo}
        <FundidoFinal spec={spec} />
        {!sinAudio && <AudioLayer spec={spec} />}
        {auditar && <Auditor spec={spec} modo={auditar} />}
      </AbsoluteFill>
    </ThemeProvider>
  );
};
