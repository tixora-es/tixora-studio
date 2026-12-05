/** Volumen de la música en el render (SIN React): volumen fijo o envolvente `[{t, vol}]` (ducking ya calculado) por fundidos de entrada/salida. */
export interface MusicaVolumen {
  volumen: number;
  fundidos: boolean;
  fundidoEntradaS: number;
  fundidoSalidaS: number;
  envolvente?: { t: number; vol: number }[];
}

/** Interpolación lineal de la envolvente (se mantiene el primer/último valor fuera de rango). */
export const volumenEnvolvente = (env: { t: number; vol: number }[], t: number): number => {
  if (env.length === 0) return 0;
  if (t <= env[0].t) return env[0].vol;
  for (let i = 1; i < env.length; i++) {
    if (t <= env[i].t) {
      const a = env[i - 1], b = env[i];
      return b.t === a.t ? b.vol : a.vol + ((b.vol - a.vol) * (t - a.t)) / (b.t - a.t);
    }
  }
  return env[env.length - 1].vol;
};

/** Volumen final (0–1) de la música en `tS` (segundos de la línea de tiempo) con `totalS` = duración del vídeo. */
export const volumenMusicaEn = (m: MusicaVolumen, tS: number, totalS: number): number => {
  const base = m.envolvente && m.envolvente.length > 0 ? volumenEnvolvente(m.envolvente, tS) : m.volumen;
  let f = 1;
  if (m.fundidos) {
    if (m.fundidoEntradaS > 0) f = Math.min(f, Math.max(0, tS / m.fundidoEntradaS));
    if (m.fundidoSalidaS > 0) f = Math.min(f, Math.max(0, (totalS - tS) / m.fundidoSalidaS));
  }
  return Math.max(0, Math.min(1, base * f));
};
