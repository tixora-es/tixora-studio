import { load } from './lib/instance.mjs';
import { marks } from './lib/ui.mjs';

const { dir, stopRunning } = await load();
const result = await stopRunning(dir);
const { ok, fail } = marks();
if (result === 'parada') console.log(`${ok} Tixora Studio parado.`);
else if (result === 'no-estaba') console.log('Tixora Studio no estaba en marcha.');
else {
  console.error(`${fail} No se ha podido parar. Vuelve a intentarlo.`);
  process.exitCode = 1;
}
