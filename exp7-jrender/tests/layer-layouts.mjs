/* Layout apps (1.8.219): a layout made in the composer's MCP App, run as an app of the platform.
 * - Exp7LayoutApps.read takes a whole file or none, and leaves out a box that fails alone, recorded.
 * - what built boxes call (exp7) is the composer's own screen/link.js, word for word.
 * - the page refuses frames from anywhere, and each built page may load nothing; a new data repo is public and what an app shares is
 *   sealed before it goes there (ubSeal opens with its key and no other app's id).
 * The app running, saving, offline, on a second computer and trying to leak is checked in Chrome (docs/user-hw-1.8.200.md). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Checks } from './lib/check.mjs';
import { leanText } from './lib/lean.mjs';

export async function layerLayouts(load, file) {
  const C = Checks('layouts'), w = await load(), A = w.Exp7LayoutApps, F = w.Exp7Fail, text = leanText(file, { noPaused: true });
  const box = (id, o) => Object.assign({ id, name: 'Box ' + id, box: { x: 0, y: 0, w: 600, h: 300, turn: 0 }, depth: 1, page: 'page1', kind: 'html', content: '<!doctype html><p>made up</p>' }, o);
  const app = o => Object.assign({ format: 'exp7-layout-app/1', id: 'made', name: 'Made up', board: { w: 9, h: 19.5 }, pages: ['page1', 'page2'], boxes: [box('a'), box('b', { page: 'page2', group: 'g' })] }, o);
  const read = v => A.read('made', JSON.parse(JSON.stringify(v))), n0 = F.records().length, ok = read(app());
  C.ok('a whole file reads, with its pages and boxes', ok !== F.FAIL && ok.boxes.map(b => b.id).join() === 'a,b' && ok.pages.join() === 'page1,page2' && ok.left.length === 0 && F.records().length === n0);
  C.ok('one without pages is one page', (r => r !== F.FAIL && r.pages.join() === '')(read((() => { const v = app({ boxes: [box('a', { page: undefined })] }); delete v.pages; return v; })())));
  const bad = { format: 'exp7-layout-app/2', id: 'other', name: ' ', board: { w: 0, h: 1 }, pages: ['page1', 'page1'], boxes: 'none' };
  Object.keys(bad).forEach(k => C.ok('a file whose ' + k + ' fails is no app', read(app({ [k]: bad[k] })) === F.FAIL));
  C.ok('nor one with a field more', read(app({ more: 1 })) === F.FAIL); C.ok('nor one with no box that reads', read(app({ boxes: [box('a', { depth: 0 })] })) === F.FAIL);
  const boxes = { id: '../x', name: '', page: 'page9', depth: 1.5, kind: 'js', content: 5, group: '-', box: { x: 0, y: 0, w: -1, h: 1, turn: 0 }, extra: 1 };
  Object.keys(boxes).forEach(k => { const n = F.records().length, r = read(app({ boxes: [box('a'), box('b', { [k]: boxes[k] })] })); C.ok('a box whose ' + k + ' fails is left out alone, recorded', r !== F.FAIL && r.boxes.map(b => b.id).join() === 'a' && r.left.length === 1 && F.records().length === n + 1); });
  C.ok('two boxes of one id: the second is left out', (r => r !== F.FAIL && r.boxes.length === 1 && r.left.join() === 'a')(read(app({ boxes: [box('a'), box('a')] }))));
  C.ok('a picture is base64', (r => r.left.join() === 'b')(read(app({ boxes: [box('a'), box('b', { kind: 'png', content: '"><p>' })] }))));
  C.ok('the pages with a box, in order', A.shownPages(read(app({ pages: ['page3', 'page2', 'page1'] }))).join() === 'page2,page1');
  const link = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../exp7-composer-mcp/screen/link.js'), 'utf8');
  C.ok('exp7 is the composer\'s link.js, word for word', text.includes(link.replace(/<\/script/g, '<\\/script')));
  C.ok('a built page starts with a policy that loads nothing', w.Exp7ComposerLink.wrap('<!doctype html><p>', 'a', {}).startsWith('<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\';'));
  C.ok('the page takes no frame from anywhere, before anything else of it', /^[\s\S]{0,700}<meta http-equiv="Content-Security-Policy" content="frame-src 'none'">\s*<title>/.test(text));
  C.ok('a frame may run scripts and nothing else', text.includes("m.setAttribute('sandbox', 'allow-scripts')") && !/allow-same-origin/.test(text));
  C.ok('a new data repo is public, and says the data is sealed', /name:repo,description:"[^"]*sealed \(encrypted\)[^"]*",private:false,/.test(text) && !/private:true/.test(text));
  C.ok('what an app shares goes there by the sealed backup alone', !/layoutKeep[\s\S]{0,900}method:"PUT"/.test(text.slice(text.indexOf('function layoutKeep('))) && text.includes('ubQueue(r.did,data)'));
  return C;
}
