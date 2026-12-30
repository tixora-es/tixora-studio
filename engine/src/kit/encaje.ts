import { useLayoutEffect, useRef } from "react";

/**
 * Última red: si lo pintado dentro de la caja no cabe (textos largos, fuente del diseño más ancha de lo previsto),
 * se reduce el conjunto hasta que cabe. Se mide ya maquetado y sin contar transformaciones, así que cada
 * fotograma da siempre el mismo resultado. Con contenido normal no hace nada.
 */
export function useEncaje<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let arriba = 0;
    let abajo = el.clientHeight;
    let ancho = el.clientWidth;
    for (const hijo of Array.from(el.children) as HTMLElement[]) {
      if (!(hijo instanceof HTMLElement) || getComputedStyle(hijo).position === "absolute") continue;
      arriba = Math.min(arriba, hijo.offsetTop);
      abajo = Math.max(abajo, hijo.offsetTop + hijo.offsetHeight);
      ancho = Math.max(ancho, hijo.scrollWidth);
    }
    const k = Math.min(1, el.clientHeight / (abajo - arriba), el.clientWidth / ancho);
    el.style.transform = k < 0.995 ? `scale(${k})` : "";
    el.style.transformOrigin = ancho > el.clientWidth ? "0% 50%" : "50% 50%";
  });
  return ref;
}
