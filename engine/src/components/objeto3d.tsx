// Objetos 3D brillantes (three.js) sobre fondo transparente, con flotación en bucle exacto y sombra suave.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { z } from "zod";
import type { Objeto3dProps } from "../spec";
import { useScene, useTheme } from "../kit/theme";

type Datos = z.infer<typeof Objeto3dProps>;
type Colores = Record<"acento" | "acento2" | "blanco" | "oscuro", string>;

const material = (color: string) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12 });
const luz = (color: string) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65, roughness: 0.4 });

/** Cada objeto cabe en un cubo de lado 2 centrado en el origen. */
function modelo(tipo: Datos["objetos"][number]["tipo"], color: string, c: Colores): THREE.Group {
  const g = new THREE.Group();
  const principal = material(color);
  const blanco = material(c.blanco), oscuro = material(c.oscuro);
  const detalle = color === c.blanco ? c.acento : c.blanco;
  const pon = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const caja = (w: number, h: number, d: number, r = 0.1) => new RoundedBoxGeometry(w, h, d, 5, r);
  const bola = (r: number) => new THREE.SphereGeometry(r, 48, 32);
  const cilindro = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 48);
  if (tipo === "robot") {
    pon(bola(0.9), blanco).scale.set(1.05, 0.88, 0.92);
    pon(caja(1.3, 0.74, 0.3, 0.14), oscuro, 0, 0.04, 0.74);
    for (const x of [-0.3, 0.3]) pon(caja(0.22, 0.34, 0.08, 0.04), luz(c.acento2), x, 0.04, 0.92);
    for (const x of [-0.96, 0.96]) pon(cilindro(0.24, 0.2), principal, x, 0, 0).rotation.z = Math.PI / 2;
    pon(new THREE.TorusGeometry(0.56, 0.12, 24, 64), principal, 0, -0.76, 0).rotation.x = Math.PI / 2;
  } else if (tipo === "globo") {
    pon(caja(1.9, 1.3, 0.55, 0.27), principal, 0, 0.1, 0);
    const cola = pon(new THREE.ConeGeometry(0.28, 0.6, 32), principal, -0.45, -0.68, 0);
    cola.rotation.z = Math.PI + 0.5;
    for (const x of [-0.46, 0, 0.46]) pon(bola(0.14), material(detalle), x, 0.1, 0.3);
  } else if (tipo === "movil") {
    pon(caja(1.05, 2, 0.16, 0.07), oscuro);
    pon(caja(0.92, 1.84, 0.05, 0.02), principal, 0, 0, 0.08);
    for (const [y, w, x] of [[0.55, 0.6, -0.08], [0.15, 0.5, 0.12], [-0.25, 0.64, -0.06]] as const) pon(caja(w, 0.26, 0.08, 0.04), blanco, x, y, 0.12);
    pon(bola(0.09), luz(c.acento2), 0.25, -0.65, 0.14);
  } else if (tipo === "portatil") {
    pon(caja(1.7, 1.12, 0.1, 0.05), oscuro, 0, 0.24, -0.3);
    pon(caja(1.56, 0.98, 0.04, 0.02), principal, 0, 0.24, -0.23);
    for (const [y, w] of [[0.5, 1.2], [0.25, 0.85], [0, 1.0]] as const) pon(caja(w, 0.1, 0.04, 0.02), blanco, -(1.2 - w) / 2, y, -0.19);
    pon(caja(1.9, 0.12, 1.1, 0.05), blanco, 0, -0.38, 0.2);
    pon(caja(0.6, 0.02, 0.34, 0.008), oscuro, 0, -0.31, 0.45);
  } else if (tipo === "engranaje") {
    pon(new THREE.TorusGeometry(0.58, 0.24, 32, 64), principal);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      pon(caja(0.28, 0.36, 0.42, 0.08), principal, Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0).rotation.z = a - Math.PI / 2;
    }
    pon(bola(0.22), blanco);
  } else if (tipo === "documento") {
    pon(caja(1.4, 1.85, 0.14, 0.06), blanco);
    pon(caja(0.6, 0.24, 0.08, 0.04), principal, -0.24, 0.6, 0.1);
    for (const [i, w] of [1.04, 0.8, 1.04, 0.6].entries()) pon(caja(w, 0.1, 0.06, 0.03), principal, -(1.04 - w) / 2, 0.18 - i * 0.26, 0.09);
  } else if (tipo === "escudo") {
    const f = new THREE.Shape();
    f.moveTo(0, 1);
    f.quadraticCurveTo(0.45, 0.72, 0.84, 0.7);
    f.quadraticCurveTo(0.88, -0.4, 0, -1);
    f.quadraticCurveTo(-0.88, -0.4, -0.84, 0.7);
    f.quadraticCurveTo(-0.45, 0.72, 0, 1);
    const geo = new THREE.ExtrudeGeometry(f, { depth: 0.28, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.1, bevelSegments: 8, curveSegments: 32 });
    pon(geo, principal, 0, 0, -0.14);
    const a = pon(caja(0.18, 0.46, 0.14, 0.06), material(detalle), -0.2, -0.08, 0.28);
    a.rotation.z = 0.75;
    const b = pon(caja(0.18, 0.86, 0.14, 0.06), material(detalle), 0.17, 0.07, 0.28);
    b.rotation.z = -0.65;
  } else {
    const mazo = new THREE.Group();
    const cabeza = new THREE.Mesh(cilindro(0.34, 1.1), principal);
    cabeza.rotation.z = Math.PI / 2;
    cabeza.position.y = 0.42;
    const mango = new THREE.Mesh(cilindro(0.11, 1.3), blanco);
    mango.position.y = -0.3;
    mazo.add(cabeza, mango);
    mazo.rotation.z = -0.7;
    mazo.position.y = 0.2;
    g.add(mazo);
    pon(cilindro(0.62, 0.24), oscuro, 0.25, -0.86, 0);
  }
  return g;
}

/** Huecos fijos (unidades; el encuadre mide 5 de lado) para que los objetos no se tapen. */
const HUECOS: Record<number, [number, number, number][]> = {
  1: [[0, 0.1, 1.5]],
  2: [[-0.4, -0.35, 1.2], [1.45, 1.4, 0.52]],
  3: [[0, -0.5, 1.12], [-1.45, 1.45, 0.52], [1.45, 1.4, 0.52]],
};

interface Mundo {
  renderer: THREE.WebGLRenderer;
  escena: THREE.Scene;
  camara: THREE.PerspectiveCamera;
  grupos: THREE.Group[];
}

export const Objeto3d: React.FC<Datos> = ({ objetos, sombra }) => {
  const th = useTheme();
  const sc = useScene();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { w, h, area } = th.canvas;
  const lado = Math.min(area.w, area.h);
  const ref = useRef<HTMLCanvasElement>(null);
  const [mundo, setMundo] = useState<Mundo | null>(null);
  const huecos = HUECOS[objetos.length]!;
  const t = (frame % Math.max(1, Math.round(sc.duracionS * fps))) / Math.max(1, Math.round(sc.duracionS * fps));
  const clave = JSON.stringify(objetos);

  useLayoutEffect(() => {
    const renderer = new THREE.WebGLRenderer({ canvas: ref.current!, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(lado, lado, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const escena = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    escena.environmentIntensity = 0.75;
    const sol = new THREE.DirectionalLight("#ffffff", 1.4);
    sol.position.set(-3, 5, 6);
    escena.add(sol);
    // Cámara larga: el encuadre en z=0 mide exactamente 5 unidades.
    const camara = new THREE.PerspectiveCamera(20, 1, 0.1, 60);
    camara.position.set(0, 0, 2.5 / Math.tan((10 * Math.PI) / 180));
    const colores: Colores = { acento: th.tema.colores.acento, acento2: th.tema.colores.acento2, blanco: "#f6f8fb", oscuro: "#15181d" };
    const grupos = objetos.map((o) => {
      const g = modelo(o.tipo, colores[o.color], colores);
      escena.add(g);
      return g;
    });
    setMundo({ renderer, escena, camara, grupos });
    return () => {
      pmrem.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, lado]);

  useLayoutEffect(() => {
    if (!mundo) return;
    mundo.grupos.forEach((g, i) => {
      const [x, y, s] = huecos[i]!;
      const fase = (t + i / 3) * Math.PI * 2;
      g.position.set(x, y + Math.sin(fase) * 0.09, 0);
      g.scale.setScalar(s);
      g.rotation.set(0.08 + Math.cos(fase) * 0.04, Math.sin(fase) * 0.32 + (i === 0 ? 0.12 : i === 1 ? 0.3 : -0.3), Math.sin(fase) * 0.02);
    });
    mundo.renderer.render(mundo.escena, mundo.camara);
    mundo.renderer.getContext().finish();
  });
  useEffect(() => () => setMundo(null), []);

  const px = lado / 5;
  const left = (w - lado) / 2, top = area.y + (area.h - lado) / 2;
  const [sx, , ss] = huecos[0]!;
  const alza = Math.sin(t * Math.PI * 2);
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}>
      {sombra && (
        <div style={{ position: "absolute", left: left + (2.5 + sx - ss * 0.9) * px, width: ss * 1.8 * px, top: top + lado * 0.9, height: 0.34 * px, borderRadius: "50%", background: "radial-gradient(closest-side, rgba(10,20,35,0.38), rgba(10,20,35,0))", transform: `scale(${1 - alza * 0.07})` }} />
      )}
      <canvas ref={ref} width={lado} height={lado} style={{ position: "absolute", left, top, width: lado, height: lado }} />
    </div>
  );
};
