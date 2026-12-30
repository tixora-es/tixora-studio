// Escena voxel: bloques con three.js (un render síncrono por fotograma) y textos encima en HTML.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { z } from "zod";
import {
  alMundo, centroAlto, encuadrar, FOV, letraDeCara, MATERIALES, montar, planosOrdenados, poseEn, posicionCamara, proyectar, superficie, zonaDe,
  type Colocado, type ColorVoxel, type EscenaVoxel, type EscenaVoxelProps, type EstiloVoxel, type V3,
} from "../spec";
import { bestInk, mix, withAlpha } from "../kit/color";
import { AnimText } from "../kit/text";
import { useScene, useTheme } from "../kit/theme";

/** Aspecto de cada familia; los colores salen del diseño. */
const AMBIENTE: Record<EstiloVoxel, { oscuro: boolean; suelo: number; hemi: number; sol: number; sombra: number; peana: boolean }> = {
  estudio_claro: { oscuro: false, suelo: 0.04, hemi: 1.9, sol: 1.7, sombra: 0.16, peana: false },
  estudio_oscuro: { oscuro: true, suelo: 0.1, hemi: 1.0, sol: 1.5, sombra: 0.45, peana: false },
  maqueta: { oscuro: false, suelo: 0.08, hemi: 1.6, sol: 2.1, sombra: 0.22, peana: true },
  presentador_movil: { oscuro: false, suelo: 0.06, hemi: 2.0, sol: 1.5, sombra: 0.14, peana: false },
  portada: { oscuro: false, suelo: 0.04, hemi: 1.8, sol: 1.9, sombra: 0.2, peana: false },
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const rebote = (d: number) => (d <= 0 ? 0 : 1 - Math.exp(-7 * d) * Math.cos(12 * d));
const jitter = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

function useAspecto() {
  const th = useTheme();
  const colores = th.tema.colores;
  const estilo: EstiloVoxel = th.voxel ?? "estudio_claro";
  const base = AMBIENTE[estilo];
  const oscuro = base.oscuro || bestInk(colores.fondo, ["#ffffff", "#111111"]) === "#ffffff";
  const fondo = base.oscuro && bestInk(colores.fondo, ["#ffffff", "#111111"]) !== "#ffffff" ? "#0c141d" : colores.fondo;
  return { th, estilo, base, oscuro, fondo, color: (c: ColorVoxel) => (c in MATERIALES ? MATERIALES[c as keyof typeof MATERIALES] : colores[c as keyof typeof colores]!) };
}
type Aspecto = ReturnType<typeof useAspecto>;

/** Textura con el texto de una pantalla; la fuente ya está cargada. */
function textura(w: number, h: number, lineas: string[], letra: number, fondo: string, tinta: string, acento: string, familia: string) {
  const px = 32;
  const lienzo = document.createElement("canvas");
  lienzo.width = w * px;
  lienzo.height = h * px;
  const c = lienzo.getContext("2d")!;
  c.fillStyle = fondo;
  c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.fillStyle = acento;
  c.fillRect(0, 0, lienzo.width, px * 0.35);
  c.textAlign = "center";
  c.textBaseline = "middle";
  const alto = lienzo.height / Math.max(3, lineas.length + 0.5);
  lineas.forEach((l, i) => {
    let tam = letra * px;
    c.font = `600 ${tam}px ${familia}`;
    const ancho = c.measureText(l).width;
    if (ancho > lienzo.width * 0.92) c.font = `600 ${(tam *= (lienzo.width * 0.92) / ancho)}px ${familia}`;
    c.fillStyle = tinta;
    c.fillText(l, lienzo.width / 2, lienzo.height / 2 + (i - (lineas.length - 1) / 2) * alto);
  });
  const t = new THREE.CanvasTexture(lienzo);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

interface Mundo {
  renderer: THREE.WebGLRenderer;
  escena: THREE.Scene;
  camara: THREE.PerspectiveCamera;
  grupos: THREE.Group[];
  haces: THREE.Mesh[];
  liberar: () => void;
}

function crearMundo(canvas: HTMLCanvasElement, w: number, h: number, datos: EscenaVoxel, colocados: Colocado[], a: Aspecto): Mundo {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.setSize(w, h, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(FOV, w / h, 1, 4000);
  const basura: { dispose: () => void }[] = [];
  const guardar = <T extends { dispose: () => void }>(x: T) => (basura.push(x), x);
  const cubo = guardar(new RoundedBoxGeometry(0.98, 0.98, 0.98, 1, 0.09));
  const material = guardar(new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.04 }));
  const { colores, tipografias } = a.th.tema;

  const grupos = colocados.map((c) => {
    const grupo = new THREE.Group();
    const bloques = superficie(c.modelo.bloques);
    const malla = guardar(new THREE.InstancedMesh(cubo, material, bloques.length));
    const matriz = new THREE.Matrix4();
    const tono = new THREE.Color();
    bloques.forEach((b, i) => {
      malla.setMatrixAt(i, matriz.makeTranslation(b.x + 0.5, b.y + 0.5, b.z + 0.5));
      malla.setColorAt(i, tono.set(a.color(b.c)).multiplyScalar(1 + jitter(b.x, b.y, b.z) * 0.07));
    });
    malla.castShadow = true;
    malla.receiveShadow = true;
    grupo.add(malla);
    const cara = c.modelo.cara;
    if (cara && c.objeto.lineas?.length) {
      const fondo = cara.oscura ? mix(colores.acento, "#000000", 0.45) : "#f7fafc";
      const mapa = guardar(textura(cara.w, cara.h, c.objeto.lineas, letraDeCara(cara, c.objeto.lineas), fondo, cara.oscura ? "#ffffff" : "#14202b", colores.acento2, `"${tipografias.texto}", sans-serif`));
      const plano = new THREE.Mesh(guardar(new THREE.PlaneGeometry(cara.w, cara.h)), guardar(new THREE.MeshBasicMaterial({ map: mapa, toneMapped: false })));
      plano.position.set(cara.x + cara.w / 2, cara.y + cara.h / 2, cara.z + 0.06);
      grupo.add(plano);
    }
    escena.add(grupo);
    return grupo;
  });

  // Suelo, peana y luces.
  const cajas = colocados.map((c) => c.caja);
  const lim = (i: number, f: (...n: number[]) => number, campo: "min" | "max") => (cajas.length ? f(...cajas.map((c) => c[campo][i]!)) : 0);
  const [x0, x1, z0, z1] = [lim(0, Math.min, "min"), lim(0, Math.max, "max"), lim(2, Math.min, "min"), lim(2, Math.max, "max")];
  const centro: V3 = [(x0 + x1) / 2, 0, (z0 + z1) / 2];
  const radio = Math.max(24, Math.hypot(x1 - x0, z1 - z0) / 2 + 12);
  if (a.base.peana) {
    const peana = new THREE.Mesh(guardar(new THREE.BoxGeometry(x1 - x0 + 10, 3, z1 - z0 + 10)), guardar(new THREE.MeshStandardMaterial({ color: mix(a.fondo, colores.acento, 0.22), roughness: 0.85 })));
    peana.position.set(centro[0], -1.52, centro[2]);
    peana.receiveShadow = true;
    escena.add(peana);
  }
  const disco = new THREE.Mesh(guardar(new THREE.CircleGeometry(radio, 64)), guardar(new THREE.MeshBasicMaterial({ color: mix(a.fondo, a.oscuro ? colores.acento2 : colores.acento, a.base.suelo), transparent: true, opacity: a.base.peana ? 0 : 0.85, depthWrite: false })));
  disco.rotation.x = -Math.PI / 2;
  disco.position.set(centro[0], -0.06, centro[2]);
  escena.add(disco);
  const sombras = new THREE.Mesh(guardar(new THREE.PlaneGeometry(radio * 3, radio * 3)), guardar(new THREE.ShadowMaterial({ opacity: a.base.sombra })));
  sombras.rotation.x = -Math.PI / 2;
  sombras.position.set(centro[0], -0.02, centro[2]);
  sombras.receiveShadow = true;
  escena.add(sombras);

  const fuerza = datos.luces.intensidad;
  escena.add(new THREE.HemisphereLight(a.oscuro ? "#9fc4e8" : "#ffffff", a.oscuro ? "#101a26" : mix(a.fondo, "#6b6258", 0.45), a.base.hemi * fuerza));
  const sol = new THREE.DirectionalLight(a.oscuro ? "#d8e8ff" : "#fff4e6", a.base.sol * fuerza);
  const dir = (datos.luces.direccion * Math.PI) / 180;
  sol.position.set(centro[0] + Math.sin(dir) * radio, radio * 1.4, centro[2] + Math.abs(Math.cos(dir)) * radio);
  sol.target.position.set(...centro);
  sol.castShadow = true;
  sol.shadow.mapSize.set(1024, 1024);
  const s = sol.shadow.camera;
  [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-radio, radio, radio, -radio, 1, radio * 5];
  sol.shadow.bias = -0.0006;
  sol.shadow.normalBias = 0.4;
  escena.add(sol, sol.target);
  guardar(sol.shadow);
  for (const acento of datos.luces.acentos) {
    const c = colocados.find((x) => x.objeto.id === acento.objeto);
    if (!c) continue;
    const luz = new THREE.PointLight(a.color(acento.color), 260, 40, 1.6);
    const p = centroAlto(c);
    luz.position.set(p[0], p[1] + 3, c.caja.max[2] + 3);
    escena.add(luz);
  }

  const haces = datos.conexiones.map((k) => {
    const haz = new THREE.Mesh(guardar(new THREE.BoxGeometry(0.5, 0.5, 1)), guardar(new THREE.MeshBasicMaterial({ color: a.color(k.color), transparent: true, opacity: 0.85, toneMapped: false })));
    escena.add(haz);
    return haz;
  });

  return {
    renderer, escena, camara, grupos, haces,
    liberar: () => {
      basura.forEach((x) => x.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

/** Coloca cada grupo en el instante `t`, con sus animaciones. */
function animar(grupo: THREE.Group, c: Colocado, i: number, t: number, dur: number) {
  const o = c.objeto;
  let [x, y, z] = c.base;
  let escala = o.escala, giro = (o.giro * Math.PI) / 180;
  for (const an of o.animaciones) {
    const d = t - an.desde * dur;
    if (an.tipo === "aparecer") escala *= rebote(d);
    else if (d <= 0) continue;
    else if (an.tipo === "flotar") y += Math.sin(d * 2.2) * 0.8 * clamp01(d);
    else if (an.tipo === "girar") giro += d * 1.1;
    else if (an.tipo === "saltar") y += Math.abs(Math.sin(d * 4.5)) * 2.5 * clamp01(1 - d / 2.4);
    else if (an.tipo === "latir") escala *= 1 + 0.06 * Math.sin(d * 6);
    else if (an.tipo === "mover" && an.hacia) {
      const k = clamp01(d / Math.max(1, dur * 0.45));
      const e = k * k * (3 - 2 * k);
      x += (an.hacia.x - o.x) * e;
      z += (an.hacia.z - o.z) * e;
    }
  }
  // Respiración leve de los personajes.
  const respira = o.modelo === "persona" || o.modelo === "robot" ? 1 + Math.sin(t * 2.4 + i) * 0.006 : 1;
  grupo.visible = escala > 0.001;
  grupo.position.set(x, y, z);
  grupo.rotation.y = giro;
  grupo.scale.set(escala, escala * respira, escala);
}

export const EscenaVoxelC: React.FC<z.infer<typeof EscenaVoxelProps>> = ({ escena, titular, destacadas, etiqueta, tarjeta }) => {
  // El spec se vuelve a validar en cada fotograma: se conserva el mismo objeto para no rehacer el mundo 3D.
  const clave = JSON.stringify(escena);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const datos = useMemo(() => escena, [clave]);
  const a = useAspecto();
  const { th, estilo, oscuro, fondo } = a;
  const { canvas, tema, fonts } = th;
  const { w, h, u } = canvas;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  // La duración de la escena, no la de la composición.
  const dur = useScene().duracionS;
  const aspecto = w / h;
  const conTitular = !!titular && !th.haySubtitulos;
  const conTarjeta = !!tarjeta;
  const { colocados, planos, poses, zona } = useMemo(() => {
    const { colocados } = montar(datos);
    const zona = zonaDe(estilo, w, h, { titular: conTitular, tarjeta: conTarjeta });
    const planos = planosOrdenados(datos);
    return { colocados, zona, planos, poses: planos.map((p) => encuadrar(p, colocados, zona, w / h)) };
  }, [datos, estilo, w, h, conTitular, conTarjeta]);
  const pose = poseEn(poses, planos, t, dur);

  // El texto de las pantallas se dibuja en un canvas: la fuente tiene que estar cargada.
  const [fuente] = useState(() => delayRender("Fuente de las pantallas voxel", { timeoutInMilliseconds: 30_000 }));
  const [listo, setListo] = useState(false);
  useEffect(() => {
    let vivo = true;
    const cargar = async () => {
      // Las fuentes del tema se añaden a document.fonts en otro efecto: se espera a que terminen.
      for (let i = 0; i < 100 && tema.fuentes.some((f) => f.familia === tema.tipografias.texto) && ![...document.fonts].some((f) => f.family.replace(/"/g, "") === tema.tipografias.texto && f.status === "loaded"); i++)
        await new Promise((r) => setTimeout(r, 50));
      if (vivo) setListo(true);
    };
    void cargar();
    return () => {
      vivo = false;
    };
  }, [tema]);

  const ref = useRef<HTMLCanvasElement>(null);
  const mundo = useRef<Mundo | null>(null);
  useLayoutEffect(() => {
    if (!listo) return;
    mundo.current = crearMundo(ref.current!, w, h, datos, colocados, a);
    return () => {
      mundo.current?.liberar();
      mundo.current = null;
    };
    // `a` se deriva del tema, que no cambia durante el render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, datos, colocados, w, h]);

  useLayoutEffect(() => {
    const m = mundo.current;
    if (!m) return;
    colocados.forEach((c, i) => animar(m.grupos[i]!, c, i, t, dur));
    datos.conexiones.forEach((k, i) => {
      const [de, hasta] = [k.de, k.a].map((id) => colocados.find((c) => c.objeto.id === id));
      const haz = m.haces[i]!;
      const crece = clamp01((t - k.desde * dur) / 0.5);
      haz.visible = !!de && !!hasta && crece > 0;
      if (!haz.visible) return;
      const p = new THREE.Vector3(...centroAlto(de!)), q = new THREE.Vector3(...centroAlto(hasta!));
      p.y += 1;
      q.y += 1;
      const fin = p.clone().lerp(q, crece);
      haz.position.copy(p).add(fin).multiplyScalar(0.5);
      haz.scale.z = Math.max(0.01, p.distanceTo(fin));
      haz.lookAt(fin);
    });
    m.camara.position.set(...posicionCamara(pose));
    m.camara.lookAt(...pose.objetivo);
    // Desplaza el centro óptico al centro de la zona libre.
    m.camara.setViewOffset(w, h, -((zona.x0 + zona.x1) / 2 - 0.5) * w, -((zona.y0 + zona.y1) / 2 - 0.5) * h, w, h);
    m.renderer.render(m.escena, m.camara);
    // Deja el fotograma terminado antes de la captura.
    m.renderer.getContext().finish();
  });
  useLayoutEffect(() => {
    if (listo) continueRender(fuente);
  }, [listo, fuente]);

  // Etiquetas ancladas: proyección del objeto y separación para que no se pisen.
  const ocupadas: { x: number; y: number }[] = [];
  const etiquetas = datos.etiquetas.flatMap((e) => {
    const c = colocados.find((x) => x.objeto.id === e.objeto);
    const s = rebote(t - e.desde * dur);
    if (!c || s <= 0.01) return [];
    const p = proyectar(centroAlto(c), pose, zona, aspecto);
    if (p.x < 0 || p.x > 1 || p.y < 0.08 || p.y > 0.95) return [];
    const ancho = Math.min(w * 0.8, e.texto.length * 24 * u + 80 * u);
    const x = Math.max(ancho / 2 + 40 * u, Math.min(w - ancho / 2 - 40 * u, p.x * w));
    let y = Math.max(zona.y0 * h - 30 * u, p.y * h - 70 * u);
    while (ocupadas.some((o) => Math.abs(o.y - y) < 90 * u && Math.abs(o.x - x) < w * 0.5)) y += 92 * u;
    ocupadas.push({ x, y });
    return [{ ...e, x, y, s, ancla: { x: p.x * w, y: p.y * h } }];
  });

  const tinta = oscuro ? "#ffffff" : tema.colores.texto;
  const portada = estilo === "portada";
  const verTitular = conTitular;
  const caja = oscuro ? mix(fondo, "#ffffff", 0.07) : "#ffffff";
  const fondoCss = oscuro
    ? `radial-gradient(ellipse 90% 60% at 50% 62%, ${mix(fondo, tema.colores.acento, 0.28)} 0%, ${fondo} 75%)`
    : `radial-gradient(ellipse 90% 60% at 50% 60%, ${mix(fondo, "#ffffff", 0.7)} 0%, ${fondo} 55%, ${mix(fondo, tema.colores.acento2, estilo === "presentador_movil" ? 0.45 : 0.2)} 100%)`;

  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, background: th.transparente ? "transparent" : fondoCss }}>
      <canvas ref={ref} style={{ position: "absolute", left: 0, top: 0, width: w, height: h }} />
      {verTitular && (
        <div style={{ position: "absolute", left: canvas.area.x, width: canvas.area.w, top: canvas.safe.top + (portada ? 30 : 10) * u, display: "flex", flexDirection: "column", gap: 24 * u }}>
          {etiqueta && <div style={{ fontFamily: fonts.etiqueta, fontSize: th.ts(32), letterSpacing: "0.1em", textTransform: "uppercase", color: oscuro ? tema.colores.acento2 : mix(tema.colores.acento, "#000000", 0.25) }}>{etiqueta}</div>}
          <AnimText text={titular} role="titulos" destacadas={destacadas} size={th.ts(portada ? 104 : 76) * (titular.length > 40 ? 0.82 : 1)} weight={th.pesoTitulos ?? 800} color={tinta} lineHeight={1.08} anim={portada ? "sin_animacion" : undefined} />
        </div>
      )}
      <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0 }}>
        {etiquetas.map((e, i) => (
          <g key={i} opacity={Math.min(1, e.s)}>
            <line x1={e.x} y1={e.y} x2={e.ancla.x} y2={e.ancla.y} stroke={a.color(e.color)} strokeWidth={4 * u} />
            <circle cx={e.ancla.x} cy={e.ancla.y} r={8 * u} fill={a.color(e.color)} />
          </g>
        ))}
      </svg>
      {etiquetas.map((e, i) => (
        <div key={i} style={{ position: "absolute", left: e.x, top: e.y, transform: `translate(-50%, -50%) scale(${e.s})`, whiteSpace: "nowrap", fontFamily: fonts.texto, fontWeight: 600, fontSize: 40 * u, padding: `${14 * u}px ${28 * u}px`, background: oscuro ? "rgba(10,18,28,0.94)" : "#ffffff", color: oscuro ? "#ffffff" : "#14202b", border: `${4 * u}px solid ${a.color(e.color)}`, borderLeftWidth: 14 * u, borderRadius: th.radius > 0 ? 18 * u : 0, boxShadow: `0 ${10 * u}px ${26 * u}px ${withAlpha("#000000", 0.2)}` }}>
          {e.texto}
        </div>
      ))}
      {tarjeta && (
        <div style={{ position: "absolute", right: canvas.safe.right, top: h * (portada ? 0.4 : 0.72), maxWidth: w * 0.48, padding: `${24 * u}px ${34 * u}px`, background: caja, color: tinta, borderRadius: Math.max(th.radius, 4 * u), boxShadow: `0 ${22 * u}px ${55 * u}px ${withAlpha("#000000", 0.2)}`, opacity: clamp01(portada ? 1 : (t - 0.5) * 3) }}>
          <div style={{ fontFamily: fonts.etiqueta, fontSize: th.ts(24), letterSpacing: "0.08em", textTransform: "uppercase" }}>{tarjeta.titulo}</div>
          {tarjeta.cifra && <div style={{ fontFamily: fonts.titulos, fontWeight: 800, fontSize: th.ts(80), lineHeight: 1.05, color: oscuro ? tema.colores.acento2 : mix(tema.colores.acento, "#000000", 0.2) }}>{tarjeta.cifra}</div>}
          {tarjeta.texto && <div style={{ fontFamily: fonts.texto, fontSize: th.ts(30) }}>{tarjeta.texto}</div>}
        </div>
      )}
    </div>
  );
};
