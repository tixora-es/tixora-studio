// Dibujos planos con contorno y sombra dura. Genéricos: colores del tema y, como mucho, un rótulo que llega como dato.
import React from "react";
import type { Cruce, Ilustracion } from "../spec";

export interface Pinturas {
  tinta: string;
  papel: string;
  acento: string;
  claro: string;
  bueno: string;
  aviso: string;
  malo: string;
  mono: string;
}

/** Fase del bucle (0–1): todo movimiento es periódico para que el empalme no se note. */
const onda = (t: number, desfase = 0) => Math.sin((t + desfase) * Math.PI * 2);

const Caja: React.FC<{ p: Pinturas; x: number; y: number; w: number; h: number; fill?: string; r?: number; sombra?: boolean }> = ({ p, x, y, w, h, fill, r = 0, sombra }) => (
  <>
    {sombra && <rect x={x + 10} y={y + 10} width={w} height={h} rx={r} fill={p.tinta} />}
    <rect x={x} y={y} width={w} height={h} rx={r} fill={fill ?? p.papel} stroke={p.tinta} strokeWidth={4} />
  </>
);
const Linea: React.FC<{ p: Pinturas; x: number; y: number; w: number; o?: number }> = ({ p, x, y, w, o = 0.35 }) => <rect x={x} y={y} width={w} height={12} fill={p.tinta} opacity={o} />;
const Rotulo: React.FC<{ p: Pinturas; x: number; y: number; children: string; size?: number; fill?: string; max: number }> = ({ p, x, y, children, size = 36, fill, max }) => (
  <text x={x} y={y} textAnchor="middle" fontFamily={p.mono} fontSize={Math.min(size, max / (children.length * 0.62))} fill={fill ?? p.tinta}>{children.toUpperCase()}</text>
);

/** Todas caben en una caja de 680 × 400. */
export const Dibujo: React.FC<{ tipo: Ilustracion; p: Pinturas; t: number; rotulo?: string }> = ({ tipo, p, t, rotulo }) => {
  const dibujo = (): React.ReactNode => {
    switch (tipo) {
      case "ciudad":
        return (
          <>
            {[[20, 190, 120], [150, 90, 130], [292, 150, 110], [414, 40, 120], [546, 170, 114]].map(([x, y, w], i) => (
              <g key={i}>
                <Caja p={p} x={x!} y={y!} w={w!} h={380 - y!} fill={i % 2 ? p.claro : p.acento} sombra />
                {Array.from({ length: Math.floor((340 - y!) / 54) * 2 }, (_, k) => (
                  <rect key={k} x={x! + 22 + (k % 2) * (w! - 70)} y={y! + 24 + Math.floor(k / 2) * 54} width={26} height={30} fill={p.papel} opacity={0.55 + 0.45 * Math.abs(onda(t, (i + k) / 7))} stroke={p.tinta} strokeWidth={2} />
                ))}
              </g>
            ))}
            <rect x={0} y={380} width={680} height={8} fill={p.tinta} />
          </>
        );
      case "tienda":
        return (
          <>
            <Caja p={p} x={110} y={150} w={460} h={236} sombra />
            <Caja p={p} x={90} y={36} w={500} h={72} fill={p.tinta} />
            <Rotulo p={p} x={340} y={84} fill={p.papel} max={460}>{rotulo ?? "Abierto"}</Rotulo>
            {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${90 + i * 50} 108h50v36a25 20 0 0 1-50 0z`} fill={i % 2 ? p.papel : p.claro} stroke={p.tinta} strokeWidth={4} />)}
            <Caja p={p} x={145} y={205} w={230} h={120} fill={p.claro} />
            {[0, 1, 2].map((i) => <Caja key={i} p={p} x={170 + i * 66} y={268 - i * 12} w={46} h={44 + i * 12} fill={i === 1 ? p.papel : p.acento} />)}
            <Caja p={p} x={420} y={205} w={110} h={181} fill={p.claro} />
            <circle cx={512} cy={300} r={7} fill={p.tinta} />
            <rect x={40} y={384} width={600} height={8} fill={p.tinta} />
          </>
        );
      case "portatil":
        return (
          <>
            <Caja p={p} x={90} y={20} w={500} h={320} r={18} fill={p.tinta} />
            <rect x={108} y={38} width={464} height={286} fill={p.papel} />
            {[p.malo, p.aviso, p.bueno].map((c, i) => <circle key={i} cx={134 + i * 30} cy={62} r={9} fill={c} />)}
            <rect x={108} y={84} width={464} height={4} fill={p.tinta} />
            <Caja p={p} x={132} y={108} w={416} h={90} fill={p.claro} />
            <Caja p={p} x={132} y={216} w={198} h={86} />
            <Caja p={p} x={350} y={216} w={198} h={86} fill={p.acento} />
            <rect x={150} y={134} width={90 + 130 * (0.5 + 0.5 * onda(t))} height={16} fill={p.tinta} />
            <Linea p={p} x={150} y={166} w={220} />
            <Caja p={p} x={40} y={340} w={600} h={42} r={16} fill={p.claro} sombra />
          </>
        );
      case "calendario":
        return (
          <>
            <Caja p={p} x={130} y={40} w={420} h={340} sombra />
            <Caja p={p} x={130} y={40} w={420} h={70} fill={p.acento} />
            {[200, 470].map((x) => <rect key={x} x={x} y={16} width={22} height={52} rx={11} fill={p.papel} stroke={p.tinta} strokeWidth={4} />)}
            {Array.from({ length: 15 }, (_, i) => {
              const marcado = i === 3 || i === 7 || i === 11;
              return (
                <g key={i}>
                  <Caja p={p} x={156 + (i % 5) * 76} y={136 + Math.floor(i / 5) * 76} w={60} h={60} fill={marcado ? p.claro : p.papel} />
                  {marcado && <path d={`M${170 + (i % 5) * 76} ${167 + Math.floor(i / 5) * 76}l12 12 22-24`} fill="none" stroke={p.tinta} strokeWidth={7} />}
                </g>
              );
            })}
          </>
        );
      case "movil":
        return (
          <>
            <Caja p={p} x={230} y={0} w={220} h={392} r={34} fill={p.tinta} />
            <rect x={244} y={16} width={192} height={360} rx={22} fill={p.papel} />
            <rect x={300} y={28} width={80} height={14} rx={7} fill={p.tinta} />
            {[0, 1, 2, 3].map((i) => (
              <g key={i} transform={`translate(0 ${4 * onda(t, i / 4)})`}>
                <Caja p={p} x={i % 2 ? 306 : 258} y={66 + i * 74} w={116} h={54} r={14} fill={i % 2 ? p.claro : p.papel} />
                <Linea p={p} x={(i % 2 ? 306 : 258) + 16} y={80 + i * 74} w={72} />
                <Linea p={p} x={(i % 2 ? 306 : 258) + 16} y={100 + i * 74} w={46} />
              </g>
            ))}
          </>
        );
      case "documentos":
        return (
          <>
            {[[150, 40, -9], [260, 26, 2], [370, 52, 10]].map(([x, y, r], i) => (
              <g key={i} transform={`translate(0 ${6 * onda(t, i / 3)}) rotate(${r} ${x! + 80} ${y! + 160})`}>
                <Caja p={p} x={x!} y={y!} w={170} h={300} sombra />
                <rect x={x! + 22} y={y! + 28} width={90} height={20} fill={i === 1 ? p.acento : p.claro} stroke={p.tinta} strokeWidth={3} />
                {[0, 1, 2, 3, 4].map((k) => <Linea key={k} p={p} x={x! + 22} y={y! + 82 + k * 36} w={k % 2 ? 90 : 126} />)}
              </g>
            ))}
          </>
        );
      case "reloj":
        return (
          <>
            <circle cx={350} cy={210} r={176} fill={p.tinta} />
            <circle cx={340} cy={200} r={176} fill={p.papel} stroke={p.tinta} strokeWidth={6} />
            {Array.from({ length: 12 }, (_, i) => <rect key={i} x={336} y={40} width={8} height={26} fill={p.tinta} transform={`rotate(${i * 30} 340 200)`} />)}
            <rect x={332} y={110} width={16} height={100} fill={p.tinta} transform="rotate(-60 340 200)" />
            <rect x={336} y={66} width={8} height={144} fill={p.acento} transform={`rotate(${t * 360} 340 200)`} />
            <circle cx={340} cy={200} r={16} fill={p.claro} stroke={p.tinta} strokeWidth={4} />
          </>
        );
      case "paquetes":
        return (
          <>
            {[[110, 220, 170, 160], [292, 220, 170, 160], [474, 270, 120, 110], [200, 62, 170, 154]].map(([x, y, w, h], i) => (
              <g key={i} transform={i === 3 ? `translate(0 ${-10 - 10 * onda(t)})` : undefined}>
                <Caja p={p} x={x!} y={y!} w={w!} h={h!} sombra />
                <Caja p={p} x={x! + w! / 2 - 20} y={y!} w={40} h={h!} fill={i % 2 ? p.claro : p.acento} />
              </g>
            ))}
            <rect x={60} y={380} width={570} height={8} fill={p.tinta} />
          </>
        );
      case "grafico":
        return (
          <>
            <Caja p={p} x={90} y={20} w={500} h={360} sombra />
            {[90, 140, 120, 200, 260].map((h, i) => <Caja key={i} p={p} x={130 + i * 88} y={340 - h} w={60} h={h} fill={i === 4 ? p.acento : p.claro} />)}
            <path d="M140 220L250 170L330 190L430 110L520 60" fill="none" stroke={p.tinta} strokeWidth={8} />
            <circle cx={520} cy={60} r={14 + 3 * onda(t)} fill={p.bueno} stroke={p.tinta} strokeWidth={4} />
          </>
        );
      case "sobre":
        return (
          <g transform={`translate(0 ${8 * onda(t)})`}>
            <Caja p={p} x={130} y={80} w={420} h={270} sombra />
            <path d="M130 80L340 244L550 80" fill={p.claro} stroke={p.tinta} strokeWidth={5} strokeLinejoin="round" />
            <path d="M130 350L284 206M550 350L396 206" stroke={p.tinta} strokeWidth={4} />
            <circle cx={548} cy={84} r={44} fill={p.malo} stroke={p.tinta} strokeWidth={5} />
            <text x={548} y={101} textAnchor="middle" fontFamily={p.mono} fontSize={48} fill={p.papel}>1</text>
          </g>
        );
      case "lista":
        return (
          <>
            <Caja p={p} x={150} y={20} w={380} h={364} sombra />
            {[0, 1, 2, 3].map((i) => (
              <g key={i}>
                <Caja p={p} x={186} y={58 + i * 78} w={46} h={46} fill={i < 3 ? p.claro : p.papel} />
                {i < 3 && <path d={`M196 ${81 + i * 78}l10 10 18-20`} fill="none" stroke={p.tinta} strokeWidth={6} />}
                <Linea p={p} x={256} y={68 + i * 78} w={230} />
                <Linea p={p} x={256} y={90 + i * 78} w={150} o={0.2} />
              </g>
            ))}
          </>
        );
    }
  };
  return <svg width={680} height={400} viewBox="0 0 680 400" style={{ overflow: "visible" }}>{dibujo()}</svg>;
};

/** Objeto que cruza una costura: caja de 280 × 260 centrada en ella. */
export const Cruzado: React.FC<{ tipo: Cruce; p: Pinturas; t: number }> = ({ tipo, p, t }) => {
  const trazo = { stroke: p.tinta, strokeWidth: 5, strokeLinejoin: "round" as const };
  const sombreado = (d: string, fill: string) => (
    <>
      <path d={d} transform="translate(10 10)" fill={p.tinta} />
      <path d={d} fill={fill} {...trazo} />
    </>
  );
  const dibujo = () => {
    switch (tipo) {
      case "burbuja":
        return (
          <>
            {sombreado("M20 40h240v140H110l-50 46 8-46H20z", p.claro)}
            {[80, 140, 200].map((x, i) => <circle key={x} cx={x} cy={110 - 8 * Math.max(0, onda(t, -i / 6))} r={16} fill={p.tinta} />)}
          </>
        );
      case "nube":
        return sombreado("M70 190h140a50 50 0 0 0 6-99 66 66 0 0 0-126-14 58 58 0 0 0-20 113z", p.papel);
      case "sol":
        return (
          <>
            {Array.from({ length: 10 }, (_, i) => <rect key={i} x={135} y={8} width={10} height={36} fill={p.tinta} transform={`rotate(${i * 36 + t * 36} 140 130)`} />)}
            <circle cx={140} cy={130} r={76} fill="#ffe59a" {...trazo} />
          </>
        );
      case "luna":
        return sombreado("M170 40a96 96 0 1 0 60 160 80 80 0 0 1-60-160z", "#fbe8b0");
      case "avion_papel":
        return (
          <>
            {sombreado("M16 130L262 40L170 220L128 156z", p.papel)}
            <path d="M262 40L128 156" {...trazo} fill="none" />
          </>
        );
      case "flecha":
        return sombreado("M16 96h150V50l100 80-100 80v-46H16z", p.papel);
      case "papeles":
        return (
          <>
            {[[30, 40, -16], [104, 66, 6], [150, 20, 20]].map(([x, y, r], i) => (
              <g key={i} transform={`translate(0 ${7 * onda(t, i / 3)}) rotate(${r} ${x! + 45} ${y! + 60})`}>
                <rect x={x! + 8} y={y! + 8} width={92} height={124} fill={p.tinta} />
                <rect x={x} y={y} width={92} height={124} fill={p.papel} {...trazo} />
                {[0, 1, 2].map((k) => <rect key={k} x={x! + 16} y={y! + 26 + k * 28} width={60} height={10} fill={p.tinta} opacity={0.35} />)}
              </g>
            ))}
          </>
        );
      case "engranaje":
        return (
          <g transform={`rotate(${t * 45} 140 130)`}>
            {Array.from({ length: 8 }, (_, i) => <rect key={i} x={116} y={22} width={48} height={50} fill={p.acento} {...trazo} transform={`rotate(${i * 45} 140 130)`} />)}
            <circle cx={140} cy={130} r={80} fill={p.acento} {...trazo} />
            <circle cx={140} cy={130} r={30} fill={p.papel} {...trazo} />
          </g>
        );
    }
  };
  return <svg width={280} height={260} viewBox="0 0 280 260" style={{ overflow: "visible", transform: `translateY(${7 * onda(t, 0.25)}px)` }}>{dibujo()}</svg>;
};
