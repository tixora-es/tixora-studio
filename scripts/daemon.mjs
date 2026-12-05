// Solo Windows: mantiene el servidor como hijo con consola oculta (ver start.mjs).
import { spawn } from 'node:child_process';
import { main, root } from './lib/instance.mjs';

const child = spawn(process.execPath, [main, ...process.argv.slice(2)], { cwd: root, windowsHide: true, stdio: 'inherit' });
child.on('error', () => process.exit(1));
child.on('exit', (code) => process.exit(code ?? 1));
