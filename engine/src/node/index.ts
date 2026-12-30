/** API Node del motor para el servidor (CJS en dist-node/node). El compositor es `src/index.ts`. */
export { bundleEngine, engineSourceHash } from "./bundle";
export { renderVideo, renderStillAt, renderStillsAt, renderParams, RenderCancelledError, COMPOSITION_ID, glDe, opcionesChrome } from "./render";
export type { RenderVideoOptions, RenderVideoResult, Graficos } from "./render";
export { resolveBrowserExecutable, downloadBrowser, ENGINE_ROOT } from "./browser";
export * from "./media";
