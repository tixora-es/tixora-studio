export interface Capabilities { color: boolean; unicode: boolean; tty: boolean; truecolor?: boolean; columns?: number }
export function capabilities(env?: Record<string, string | undefined>, platform?: string, tty?: boolean, columns?: number): Capabilities;
export function ring(caps: Capabilities): string[];
export function banner(caps?: Capabilities): string;
export function info(
  data: { version: string; url?: string; designs?: number | null; commands: [string, string][] },
  caps?: Capabilities,
): string;
export function progressBar(done: number, total: number, caps?: Capabilities, width?: number): string;
export function marks(caps?: Capabilities): { ok: string; fail: string };
