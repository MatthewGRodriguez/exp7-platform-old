/* What a built box asks of Exp7 itself (exp7.ask), answered here as the platform answers it: its own circuit language, taken out of its lean file by the
 * build (dist/planner/), runs in a context of its own with nothing of this process in it, and screen/planner.js asks it. It starts at the first question. */
import fs from 'node:fs';
import vm from 'node:vm';

type Answer = Record<string, unknown>;
interface Planner { ask(L: unknown, F: unknown, what: string, x: unknown): Answer }
interface Lang { ready: Promise<boolean> }
let started: Promise<((what: string, json: string) => string) | null> | null = null;

const file = (name: string) => new URL('./planner/' + name, import.meta.url);
async function start() {
  if (['language.js', 'circuit.wasm', 'planner.js'].some(n => !fs.existsSync(file(n)))) return null;
  const wasm = fs.readFileSync(file('circuit.wasm'));
  const c = vm.createContext({ TextEncoder, TextDecoder, performance, document: { getElementById: () => ({}) }, JRender: { embedded: () => wasm } });
  vm.runInContext(fs.readFileSync(file('language.js'), 'utf8'), c, { filename: 'language.js' }); vm.runInContext(fs.readFileSync(file('planner.js'), 'utf8'), c, { filename: 'planner.js' });
  const g = c as unknown as { Exp7Lang: Lang; Exp7Fail: unknown; Exp7Planner: Planner };
  if (!await g.Exp7Lang.ready) return null;
  /* JSON in and out: what is made in there stays in there */
  return (what: string, json: string) => JSON.stringify(g.Exp7Planner.ask(g.Exp7Lang, g.Exp7Fail, what, JSON.parse(json)));
}
/* ask(what, x) -> the answer, or { why } */
export async function ask(what: string, x: unknown): Promise<Answer> {
  const f = await (started ||= start()); if (!f) return { why: 'the planner is not here: run npm run build' };
  return JSON.parse(f(what, JSON.stringify(x === undefined ? null : x)));
}
