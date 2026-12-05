import { load, runningInfo } from './lib/instance.mjs';

const { dir, running, urlOf } = await load();
const state = await running(dir);
console.log(state ? runningInfo(dir, urlOf(state)) : 'Tixora Studio está parado. Arráncalo con: npm start');
