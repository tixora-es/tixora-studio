// Fondos animados: luces que oscilan, rejilla de puntos, cielo y noche con luna. Periódicos para poder ir en bucle.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { mix, withAlpha } from "./color";
import { useTheme } from "./theme";

const azar = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export const Ambiente: React.FC<{ tipo: "luces" | "cielo" | "noche"; desdeS: number; periodoS: number }> = ({ tipo, desdeS, periodoS }) => {
  const th = useTheme();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { w, h, u } = th.canvas;
  const { acento, acento2, fondo, secundario } = th.tema.colores;
  const fase = (((desdeS + frame / fps) % periodoS) / periodoS) * Math.PI * 2;
  const paso = 60 * u;
  const noche = tipo === "noche";
  const base = noche
    ? `linear-gradient(180deg, ${mix(acento, "#000000", 0.82)} 0%, ${mix(acento, "#000000", 0.55)} 100%)`
    : tipo === "cielo"
      ? `linear-gradient(180deg, ${mix(acento2, "#ffffff", 0.35)} 0%, ${fondo} 100%)`
      : `linear-gradient(180deg, ${fondo} 0%, ${secundario} 100%)`;
  const luz = (x: number, y: number, r: number, color: string, i: number) => (
    <div
      style={{
        position: "absolute",
        left: x * w - r + Math.sin(fase + i * 2.1) * 60 * u,
        top: y * h - r + Math.cos(fase + i * 1.3) * 80 * u,
        width: r * 2,
        height: r * 2,
        background: `radial-gradient(circle, ${withAlpha(color, noche ? 0.22 : 0.3)} 0%, ${withAlpha(color, 0)} 68%)`,
      }}
    />
  );
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: base }}>
      {luz(0.12, 0.16, 520 * u, acento, 0)}
      {luz(0.92, 0.66, 600 * u, acento2, 1)}
      {luz(0.2, 0.9, 460 * u, acento2, 2)}
      {noche ? (
        <>
          {Array.from({ length: 40 }, (_, i) => (
            <div key={i} style={{ position: "absolute", left: azar(i) * w, top: azar(i + 99) * h * 0.7, width: 5 * u, height: 5 * u, borderRadius: 9, background: "#ffffff", opacity: 0.25 + 0.55 * Math.abs(Math.sin(fase + i)) }} />
          ))}
          <svg width={190 * u} height={190 * u} viewBox="0 0 100 100" style={{ position: "absolute", right: 30 * u, top: h * 0.27 + Math.sin(fase) * 12 * u, filter: `drop-shadow(0 0 ${30 * u}px rgba(255,233,176,0.55))` }}>
            <path d="M62 8a44 44 0 1 0 30 68A36 36 0 0 1 62 8z" fill="#fbe8b0" />
          </svg>
        </>
      ) : (
        <svg width={w} height={h + paso} style={{ position: "absolute", left: 0, top: -paso + (fase / (Math.PI * 2)) * paso }}>
          <defs>
            <pattern id="puntos-ambiente" width={paso} height={paso} patternUnits="userSpaceOnUse">
              <circle cx={paso / 2} cy={paso / 2} r={2.6 * u} fill={withAlpha(acento, 0.22)} />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#puntos-ambiente)" />
        </svg>
      )}
    </div>
  );
};
