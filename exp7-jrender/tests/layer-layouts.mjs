/* Layout apps (1.8.219): a layout made in the composer's MCP App, run as an app of the platform.
 * - Exp7LayoutApps.read takes a whole file or none, and leaves out a box that fails alone, recorded.
 * - what built boxes call (exp7) is the composer's own screen/link.js, word for word.
 * - the page refuses frames from anywhere, and each built page may load nothing; a new data repo is public and what an app shares is
 *   sealed before it goes there (ubSeal opens with its key and no other app's id).
 * - 1.8.224: a person's app runs apart, its code in a worker, so it runs in the Shortcuts app too: what its frame may hold, and that the host treats
 *   it as any other. Running it, against a real page and with a hostile one, is tests/apart (in a browser; see README.md).
 * The app running, saving, offline, on a second computer and trying to leak is checked in Chrome (docs/user-hw-1.8.200.md). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Checks } from './lib/check.mjs';
import { leanText } from './lib/lean.mjs';
import { reaches } from './lib/reaches.mjs';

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
  /* the platform's own screens (1.8.220) */
  const file0 = JSON.parse(fs.readFileSync(path.join(path.dirname(file), 'screens/platform.exp7-app.json'), 'utf8')), inLean = /<script type="application\/json" id="platform-screens"[^>]*>([^<]*)<\/script>/.exec(text);
  C.ok('the platform\'s own screens are the composer\'s file, whole', !!inLean && JSON.stringify(JSON.parse(inLean[1])) === JSON.stringify(file0));
  const own = A.read('platform', file0), of = id => own.boxes.find(b => b.id === id);
  C.ok('they read, every box, with the pages and the App box the shell names', own !== F.FAIL && own.left.length === 0 && own.pages.join() === 'page1,page2' && of('box1').page === 'page2' && /PLAT=\{apps:"page1",app:"page2",box:"box1"\}/.test(text));
  C.ok('one bar on both pages', of('topbar').content === of('box2').content && of('topbar').page !== of('box2').page);
  C.ok('their boxes load nothing from outside', own.boxes.every(b => !/https?:|\bimport\b|localStorage/.test(b.content)));
  { const css = text.slice(text.indexOf('<style>'), text.indexOf('</style>')).toLowerCase();
    C.ok('how they look stays in them: no colour of theirs is in the platform\'s own page', !['#0d1420', '#141f33', '#cda95a', '#e8c878', '#24344f'].some(c => css.includes(c))); }
  C.ok('the key field is the shell\'s, in no box', /<input type="password" id="tok"/.test(text) && own.boxes.every(b => !/<input/.test(b.content)));
  /* 1.8.221: the Shortcuts app runs no script in a frame that loads something. Only this file's own screens are written instead */
  C.ok('only the platform\'s own screens and the viewer file\'s are written, never a person\'s app', (text.match(/own:true/g) || []).length === 2 && /VB\.host=A\.host\(el,app,\{"viewer\.live":true,[^}]*\},\{own:true,/.test(text) && /PB\.host=A\.host\(el,app,PB\.data,\{own:true,/.test(text));
  C.ok('no box of the platform\'s own reaches outside itself', own.boxes.every(b => reaches(b.content) === null), own.boxes.map(b => reaches(b.content)).join());
  C.ok('that check finds one that does', ['parent.x', 'window.top', 'top.document', 'fetch(1)', 'frameElement', 'self["par"+"ent"]'].every(s => reaches('<script>' + s + '</script>') !== null));
  { const mk = t => ({ tag: t, style: {}, dataset: {}, kids: [], at: {}, out: [], setAttribute(k, v) { this.at[k] = v; }, appendChild(k) { this.kids.push(k); }, get firstChild() { return this.kids[0]; }, contentWindow: { postMessage() {} }, get contentDocument() { const o = this.out; return { open() {}, write(s) { o.push(s); }, close() {} }; } });
    const run = on => { const made = []; let quiet = null; const win = { addEventListener() {}, removeEventListener() {}, setTimeout(f) { quiet = f; }, clearTimeout() {} }, doc = { createElement: t => { const e = mk(t); made.push(e); return e; }, defaultView: win };
      A.host(Object.assign(mk('div'), { ownerDocument: doc }), read(app()), {}, Object.assign({ changed() {}, said() {}, turned() {} }, on)); return { f: made.filter(e => e.tag === 'iframe'), quiet }; };
    const s = run({}), o = run({ own: true }); let told = 0; const q = run({ quiet: () => { told++; } }); q.quiet();
    C.ok('a person\'s box is sealed and loaded; one of our own is written, with the same policy', s.f.every(f => f.at.sandbox === 'allow-scripts' && f.srcdoc && !f.out.length) && o.f.length === 2 && o.f.every(f => !f.at.sandbox && !f.srcdoc && f.out.length === 1 && f.out[0].includes("default-src 'none'")));
    C.ok('a window that runs no sealed box says so', told === 1);
    /* 1.8.224: a person's app runs apart: its code in a worker, never in the frame */
    const got = [], freed = [], saw = [], ap = run({ apart: (f, html, id, data, on) => { got.push([f, html, id, on]); return { post: m => saw.push([id, m]), free: () => freed.push(id) }; }, said: t => got.push(t) });
    C.ok('apart, a box is neither loaded nor written: its frame is handed over empty, with its page', ap.f.length === 2 && ap.f.every(f => !f.srcdoc && !f.out.length && !f.at.sandbox) && got.length === 2 && /made up/.test(got[0][1]) && got.map(g => g[2]).sort().join() === 'a,b');
    got[0][3].said({ exp7: 'hello' }); got[0][3].said({ exp7: 'set', key: 'k', there: true, value: 4 }); C.ok('what it says is done as a sealed box\'s is, and every box hears it', saw.filter(s => s[1].exp7 === 'set' && s[1].value === 4).map(s => s[0]).sort().join() === 'a,b' && saw[0][1].exp7 === 'data');
    /* 1.8.229: a box out of sight hears so when it starts and each time that changes, so it does not paint */
    { const heard = [], many = Object.assign(app(), {}), h = []; const at = run({ apart: (f, html, id, data, on) => { h.push([id, on]); return { post: m => { if (m.exp7 === 'seen') heard.push(id + (m.seen ? '+' : '-')); }, free() {} }; } }); const pageOf = Object.fromEntries(many.boxes.map(b => [b.id, b.page])), two = new Set(Object.values(pageOf)).size;
      h.forEach(([, on]) => on.said({ exp7: 'hello' })); const start = heard.slice(); const other = Object.values(pageOf).find(p => p !== (many.pages || [])[0]); if (two > 1) h.find(([id]) => pageOf[id] === many.pages[0])[1].said({ exp7: 'page', page: other });
      C.ok('a box out of sight hears it is, and hears when that changes', two > 1 && start.length === many.boxes.filter(b => b.page !== many.pages[0]).length && start.every(x => x.endsWith('-')) && heard.length > start.length && heard.slice(start.length).some(x => x.endsWith('+')) && heard.slice(start.length).some(x => x.endsWith('-')), heard.join()); }
    got[0][3].failed('it broke'); C.ok('a script of it that fails is said, by its box', /^Box [ab]: it broke\.$/.test(got[got.length - 1])); }
  { const P = w.Exp7Apart, yes = [['a', 'href', '#x'], ['img', 'src', 'data:image/png;base64,AA'], ['image', 'href', 'data:image/png;base64,AA'], ['p', 'style', 'color:red'], ['p', 'class', 'x'], ['p', 'data-href', 'https://x'], ['input', 'type', 'text'], ['p', 'aria-label', 'x'], ['path', 'd', 'M0 0'], ['animate', 'attributeName', 'r']];
    const no = [['a', 'href', 'https://x'], ['a', 'href', 'javascript:1'], ['a', 'href', ' JAVASCRIPT:1'], ['a', 'xlink:href', 'javascript:1'], ['use', 'href', 'https://x#a'], ['a', 'target', '_top'], ['a', 'ping', 'https://x'], ['a', 'download', ''], ['p', 'onclick', '1'], ['p', 'ONCLICK', '1'], ['svg', 'onload', '1'], ['img', 'src', 'https://x'], ['img', 'src', 'data:text/html,x'], ['img', 'srcset', 'x'], ['video', 'poster', 'https://x'], ['form', 'action', 'https://x'], ['button', 'formaction', 'https://x'], ['p', 'srcdoc', 'x'], ['animate', 'attributeName', 'href'], ['set', 'attributeName', 'xlink:href'], ['set', 'attributeName', 'onclick'], ['p', 'a b', 'x'], ['p', '', 'x']];
    C.ok('apart, a page may have what only shows it', yes.every(a => P.attrOk(...a)), yes.filter(a => !P.attrOk(...a)).join(' | ')); C.ok('and nothing that runs, loads from an address, sends or leads away', no.every(a => !P.attrOk(...a)), no.filter(a => P.attrOk(...a)).join(' | '));
    const bad = ['script', 'SCRIPT', 'iframe', 'frame', 'frameset', 'object', 'embed', 'link', 'meta', 'base', 'foreignObject', 'noscript', 'x y', '']; C.ok('nor an element that does', bad.every(t => !P.TAGS.test(t)) && ['div', 'canvas', 'svg', 'template', 'h1', 'my-part'].every(t => P.TAGS.test(t)), bad.filter(t => P.TAGS.test(t)).join());
    C.ok('its frame runs no script of its page and loads nothing, and the worker is made in that frame', text.includes('content="default-src \\\'none\\\'; script-src blob:; worker-src blob:;') && text.includes('new win.Worker(') && !/new (root|top|window)\.Worker\(/.test(text.slice(text.indexOf('/* Exp7Apart ('))));
    C.ok('every app of a person\'s runs apart, and nothing asks with a frame that loads', text.includes('{apart:window.Exp7Apart.run,ask:') && (text.match(/Exp7Apart\.run\b/g) || []).length === 3 && !/Exp7Apart\.sealed/.test(text)); }
  C.ok('the Apps list says when it is still reading them, and the composer\'s are read first', /platform\.loading/.test(own.boxes.find(b => b.id === 'apps').content) && /await readAtlasLayouts\(S\.cfg\);await readAtlasApps\(S\.cfg\)/.test(text));
  /* 1.8.226: a drag in an app is taken, so iOS does not move the sheet the platform is in. A stand-in page: a box drawn at a third, in it a list */
  { const outer = { defaultView: {} }, frame = { nodeType: 1, localName: 'iframe', ownerDocument: outer, scrollHeight: 0, clientHeight: 0 };
    const doc = { defaultView: { frameElement: frame, getComputedStyle: n => ({ touchAction: n.touch || 'auto', overflowY: n.over || 'visible', overflowX: 'visible' }) } }, el = o => Object.assign({ nodeType: 1, localName: 'div', ownerDocument: doc, scrollHeight: 100, clientHeight: 100, scrollWidth: 100, clientWidth: 100, scrollTop: 0, parentElement: null }, o);
    outer.defaultView.getComputedStyle = n => ({ transform: 'matrix(0.33, 0, 0, 0.33, 0, 0)', touchAction: 'auto', overflowY: 'visible', overflowX: 'visible' });
    const on = {}, opts = {}; w.Exp7Apart.still({ addEventListener(k, f, o) { on[k] = f; opts[k] = o; } });
    const drag = (target, dy, dx = 0, fingers = 1) => { let took = false; on.touchstart({ touches: [{ clientX: 0, clientY: 0 }] }); on.touchmove({ target, cancelable: true, touches: Array(fingers).fill({ clientX: dx, clientY: dy }), preventDefault() { took = true; } }); return took; };
    const list = y => el({ over: 'auto', scrollHeight: 900, scrollTop: y });
    C.ok('a drag down in an app is taken, whichever way it began', opts.touchmove.passive === false && drag(el(), 300) && drag(el(), 0, 300) && drag(el({ touch: 'none' }), 300, 0, 2));
    C.ok('a press that wobbles is not: less than 8 pixels on the screen, not in the box', !drag(el(), 23) && drag(el(), 26));
    C.ok('a list that can go that way scrolls; at its top a drag down is taken', !drag(list(50), 300) && !drag(list(0), -300) && drag(list(0), 300) && !drag(el({ parentElement: list(50) }), 300));
    C.ok('a field and a pinch are left alone', !drag(el({ localName: 'input' }), 300) && !drag(el(), 300, 0, 2));
    C.ok('it is heard on each app\'s document and round its boxes', text.includes('still(d); win.addEventListener') && text.includes('window.Exp7Apart.still(slotEl("user")')); }
  /* 1.8.225: an app fills the window unless its file says it keeps its shape */
  { const k = v => read(app(v)); C.ok('an app fills the window unless it says keep', k({}).keep === false && k({ shape: 'keep' }).keep === true && k({ shape: 'fill' }) === F.FAIL && k({ shape: null }) === F.FAIL);
    const t1 = c => A.turns(read(app({ boxes: [box('a', { content: c })] }))); C.ok('an app that turns its own pages gets no numbers for them', t1('<script>exp7.page(\'page2\')</script>') && t1("<script>parent.postMessage({ exp7: 'page', page: 'page2' }, '*')</script>") && !t1('<p>exp7 page</p>'));
    const u = (b, ww) => Math.round(A.unit(b, ww) * 1200); C.ok('the unit: all the width on a phone, a phone\'s size in a wider window, 1280 at most', u({ w: 430, h: 932 }, 402) === 402 && u({ w: 430, h: 932 }, 1100) === 430 && Math.round(A.unit({ w: 1600, h: 900 }, 3000) * 1200) === 1280, [u({ w: 430, h: 932 }, 402), u({ w: 430, h: 932 }, 1100)].join());
    C.ok('a backup that needs nobody is said in the account menu, not under the app', text.includes('to=asks?k:calm') && text.includes('<div id="layoutBackupStat"></div>')); }
  /* 1.8.228: states of a group: one shown at a time, each box running all the while */
  { const g = [{ id: 'g', states: ['s1', 's2'] }], bx = [box('a', { group: 'g', state: 's1' }), box('b', { group: 'g', state: 's2' }), box('c', { group: 'g' })], v = read(app({ groups: g, boxes: bx }));
    C.ok('an app\'s groups with states read; a box in a state that is not there is left out', v !== F.FAIL && v.left.length === 0 && read(app({ groups: g, boxes: [bx[0], box('b', { group: 'g', state: 's9' })] })).left.join() === 'b' && read(app({ boxes: [bx[2], bx[0]] })).left.join() === 'a');
    C.ok('groups that are not that are no app', [[{ id: 'g', states: ['s1'] }], [{ id: 'g', states: ['s1', 's1'] }], [{ id: 'g' }], [...g, ...g], 'g'].every(x => read(app({ groups: x, boxes: bx })) === F.FAIL));
    const mk = t => ({ tag: t, style: {}, dataset: {}, kids: [], setAttribute() {}, appendChild(k) { this.kids.push(k); }, get firstChild() { return this.kids[0]; } }), doc = { createElement: mk, defaultView: { addEventListener() {}, removeEventListener() {}, setTimeout() {}, clearTimeout() {} } }, el = Object.assign(mk('div'), { ownerDocument: doc }), heard = [], ons = {}, saidOf = [];
    A.host(el, v, {}, { changed() {}, turned() {}, said: x => saidOf.push(x), apart: (f, html, id, data, on) => { ons[id] = on; return { post: m => { if (m.name === 'state') heard.push(id + ' ' + m.value); }, free() {} }; } });
    const seen = () => el.kids.filter(k => k.style.visibility === 'visible').map(k => k.dataset.id).sort().join(), s0 = seen(); ons.b.said({ exp7: 'hello' }); const first = heard.splice(0).join(); ons.b.said({ exp7: 'show', group: 'g', state: 's2' });
    C.ok('the first state is shown to begin with, with what is in every one; then the one asked for, and its boxes hear it', s0 === 'a,c' && first === 'b s1' && seen() === 'b,c' && heard.sort().join() === 'a s2,b s2,c s2', [s0, first, seen(), heard].join(' | '));
    ons.a.said({ exp7: 'show', group: 'g', state: 's7' }); ons.a.said({ exp7: 'show', group: 'h', state: 's1' }); C.ok('one that is not there changes nothing, and is said', seen() === 'b,c' && saidOf.length === 2, saidOf.join()); }
  /* fill: a stand-in page with just what host uses */
  { const mk = t => ({ tag: t, style: {}, dataset: {}, kids: [], setAttribute() {}, appendChild(k) { this.kids.push(k); }, get firstChild() { return this.kids[0]; }, contentWindow: { postMessage() {} } });
    const doc = { createElement: mk, defaultView: { addEventListener() {}, removeEventListener() {}, setTimeout() {}, clearTimeout() {} } }, el = Object.assign(mk('div'), { ownerDocument: doc });
    const b = (id, x, y, ww, h) => box(id, { page: undefined, box: { x, y, w: ww, h, turn: 0 } }), v = app({ boxes: [b('bar', 0, 0, 1200, 200), b('main', 0, 200, 1200, 2200), b('foot', 0, 2400, 1200, 200), b('left', 100, 300, 200, 100), b('right', 900, 300, 200, 100)] }); delete v.pages;
    const h = A.host(el, read(v), {}, { changed() {}, said() {}, turned() {} }), z = { top: 0, right: 0, bottom: 0, left: 0 }, r = o => [o.left, o.top, o.width, o.height].join();
    const p = h.fill(600, 1300, 0.5, z), q = h.fill(1000, 800, 0.5, z), n = h.fill(600, 1300, 0.5, { top: 60, right: 0, bottom: 30, left: 0 });
    C.ok('fill on the artboard\'s own size is the artboard', r(p.bar) === '0,0,600,100' && r(p.main) === '0,100,600,1100' && r(p.foot) === '0,1200,600,100' && r(p.right) === '450,150,100,50');
    C.ok('a wider, lower window: bars keep their height, what is between them takes the rest, a side box keeps its side', r(q.bar) === '0,0,1000,100' && r(q.main) === '0,100,1000,600' && r(q.foot) === '0,700,1000,100' && r(q.left) === '50,150,100,50' && r(q.right) === '850,150,100,50');
    C.ok('a notch: the bar is taller by it, the foot too, and what is between starts lower', r(n.bar) === '0,0,600,160' && r(n.main) === '0,160,600,1010' && r(n.foot) === '0,1170,600,130' && r(n.left) === '50,210,100,50');
    /* 1.8.227: a low window, for a person's app: boxes down the middle get their share of the height; bars and what is between them stay as they were */
    const sq = [h.fill(1000, 800, 0.5, z), h.fill(1000, 800, 0.5, z, true)].map(o => JSON.stringify(o)); C.ok('squeezed, a page of bars and what is between them is as it was', sq[0] === sq[1]);
    const mids = app({ boxes: [b('title', 100, 400, 1000, 200), b('list', 100, 700, 1000, 700), b('buy', 300, 1500, 600, 200), b('back', 0, 0, 1200, 2600)] }); delete mids.pages; const m = A.host(Object.assign(mk('div'), { ownerDocument: doc }), read(mids), {}, { changed() {}, said() {}, turned() {} });
    const loose = m.fill(1000, 520, 0.5, z), low = m.fill(1000, 520, 0.5, z, true), tall = m.fill(600, 1300, 0.5, z, true); const over = o => o.title.top + o.title.height > o.list.top + 0.01 || o.list.top + o.list.height > o.buy.top + 0.01 || o.list.height < 1;
    C.ok('boxes down the middle of a low window stay apart, in order, each at its share of the height', over(loose) && !over(low) && Math.abs(low.list.height - 140) < 0.01 && Math.abs(low.title.top - 80) < 0.01 && r(low.back) === '0,0,1000,520' && r(tall.list) === '50,350,500,350', JSON.stringify(low));
    const tiny = h.fill(100, 100, 0.5, z); C.ok('no box is ever less than nothing', Object.keys(tiny).every(k => tiny[k].width >= 0 && tiny[k].height >= 0)); }
  /* 1.8.230: exp7.ask: a box asks the shell's planner */
  { const mine = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../exp7-composer-mcp/screen/planner.js'), 'utf8'); C.ok('the planner is the composer\'s planner.js, word for word', text.includes(mine));
    await w.Exp7Lang.ready; const ask = x => JSON.parse(JSON.stringify(w.Exp7Planner.ask(w.Exp7Lang, F, 'schedule', x))); let seed = 7, wrong = 0, none = 0, count = 0, later = 0; const R = () => (seed = seed * 48271 % 2147483647) / 2147483647, I = (a, b) => a + Math.floor(R() * (b - a + 1));
    for (let c = 0; c < 150; c++) { const S = I(20, 100), jobs = {}, N = I(2, 12), from = I(0, 5), hands = I(1, 3);
      for (let i = 0; i < N; i++) { const j = jobs['j' + i] = { length: I(1, 6), uses: { [R() < 0.6 ? 'me' : 'hands']: 1 } }; if (R() < 0.3) j.windows = [[I(0, S >> 1), S]]; if (i && R() < 0.3) j.after = ['j' + I(0, i - 1)]; }
      for (const k in jobs) if (R() < 0.4 && !Object.values(jobs).some(j => j.after && j.after.includes(k))) jobs[k].skip = I(1, 9);
      const x = { slots: S, free: { me: [[from, S, 1]], hands }, jobs }, a = ask(x), b = ask({ ...x, early: true }); if (a.why || b.why) { none++; if (!(a.why && b.why)) wrong++; continue; }
      for (const r of [a, b]) { const used = { me: Array(S).fill(0), hands: Array(S).fill(0) }; for (const k in jobs) { const p = r.jobs[k], j = jobs[k]; count++; if (p.skipped) { if (!j.skip) wrong++; continue; } if (p.end - p.start !== j.length || p.start < 0 || p.end > S) wrong++;
        for (const u in j.uses) for (let i = p.start; i < p.end; i++) used[u][i]++; if (j.windows && !j.windows.some(v => p.start >= v[0] && p.end <= v[1])) wrong++; for (const o of j.after || []) if (r.jobs[o].end > p.start) wrong++; }
        for (let i = 0; i < S; i++) if (used.me[i] > (i >= from ? 1 : 0) || used.hands[i] > hands) wrong++; }
      for (const k in jobs) if (a.jobs[k].start < b.jobs[k].start) later++; }
    C.ok('every place in a schedule is one that was asked for, and early only moves things sooner', wrong === 0 && later === 0 && none < 15 && count > 1000, [wrong, later, none, count].join());
    const j = { length: 2, uses: { me: 1 } }, q = (o, k) => ask({ slots: 20, free: { me: 1 }, jobs: { a: { ...j, ...k }, b: j }, ...o }).why;
    const nos = [ask(null).why, q({ slots: 5001 }), q({ slots: 2.5 }), q({ more: 1 }), q({ free: { me: -1 } }), q({ free: { me: [[0, 21, 1]] } }), q({ jobs: {} }), q({ effort: 11 }), q({ early: 1 }), q({}, { length: 0 }), q({}, { uses: { you: 1 } }), q({}, { after: ['c'] }), q({}, { after: ['a'] }), q({}, { windows: [[3, 3]] }), q({}, { choices: [j] }), q({}, { pin: 20 }), q({}, { skip: 0 }), q({}, { colour: 1 }), q({ jobs: { a: { ...j, skip: 1 }, b: { ...j, after: ['a'] } } })];
    C.ok('what is no question is refused, with why', nos.every(t => typeof t === 'string' && t.length > 10) && q({}) === undefined, nos.map(t => typeof t).join());
    const keeps = ask({ slots: 20, free: { me: 1 }, early: true, jobs: { a: { ...j, was: { start: 9 } }, b: j } }).jobs; C.ok('what was somewhere stays there, and the rest goes early', keeps.a.start === 9 && keeps.b.start === 0, JSON.stringify(keeps));
    const mk = t => ({ tag: t, style: {}, dataset: {}, kids: [], setAttribute() {}, appendChild(k) { this.kids.push(k); }, get firstChild() { return this.kids[0]; } }), doc = { createElement: mk, defaultView: { addEventListener() {}, removeEventListener() {}, setTimeout() {}, clearTimeout() {} } };
    const run = on => { const ons = {}, got = []; A.host(Object.assign(mk('div'), { ownerDocument: doc }), read(app()), {}, { changed() {}, turned() {}, said() {}, apart: (f, html, id, data, o) => { ons[id] = o; return { post: m => { if (m.exp7 === 'answer') got.push([id, m.n, m.answer]); }, free() {} }; }, ...on }); return { ons, got }; };
    const h = run({ ask: async (what, x) => { if (x === 'break') throw new Error('x'); return { what, x }; } }), bare = run({}); h.ons.a.said({ exp7: 'ask', n: 1, what: 'schedule', value: 5 }); h.ons.b.said({ exp7: 'ask', n: 1, what: 'schedule', value: 'break' }); h.ons.a.said({ exp7: 'ask', n: 2, what: 'schedule', value: 6 }); bare.ons.a.said({ exp7: 'ask', n: 1, what: 'schedule' }); await new Promise(r => setTimeout(r, 20));
    C.ok('the host answers the box that asked, in order; one that breaks is answered too, and so is one where nothing answers', JSON.stringify(h.got) === '[["a",1,{"what":"schedule","x":5}],["b",1,{"why":"it could not be answered"}],["a",2,{"what":"schedule","x":6}]]' && /nothing here answers/.test(bare.got[0][2].why), JSON.stringify(h.got)); }
  /* 1.8.231: one app with another (exp7.lend, exp7.offer, exp7.app) */
  { const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../exp7-composer-mcp/screen/'), Ap = (() => { const g = {}; new Function('globalThis', fs.readFileSync(dir + 'apps.js', 'utf8'))(g); return g.Exp7ComposerApps; })();
    C.ok('what is between two apps is the composer\'s apps.js, word for word', text.includes(fs.readFileSync(dir + 'apps.js', 'utf8')));
    C.ok('a file\'s uses are 1 to 4 other apps, each once', read(app({ uses: ['todo'] })).uses.join() === 'todo' && read(app()).uses.length === 0 && [[], ['made'], ['a', 'a'], ['a', 'b', 'c', 'd', 'e'], ['../x'], 'todo', null].every(u => read(app({ uses: u })) === F.FAIL));
    const mk = t => ({ tag: t, style: {}, dataset: {}, kids: [], setAttribute() {}, appendChild(k) { this.kids.push(k); }, get firstChild() { return this.kids[0]; } }), doc = { createElement: mk, defaultView: { addEventListener() {}, removeEventListener() {}, setTimeout() {}, clearTimeout() {} } };
    const run = (data, on, make) => { const ons = {}, got = []; const h = A.host(Object.assign(mk('div'), { ownerDocument: doc }), read(app()), data, { changed() {}, turned() {}, said() {}, apart: (f, html, id, d, o) => { ons[id] = o; return { post: m => { got.push([id, m]); if (make) make(ons, id, m); }, free() {} }; }, ...on }); return { h, ons, got }; };
    const owner = run({ list: [1], own: 'x' }, { unseen: true }, (ons, id, m) => { if (m.exp7 === 'do') { if (m.value === 'bad') return ons[id].said({ exp7: 'done', n: m.n, why: 'it could not be done: no' }); ons[id].said({ exp7: 'set', key: 'list', there: true, value: [1, m.value] }); ons.b.said({ exp7: 'done', n: m.n, value: 'not mine' }); ons[id].said({ exp7: 'done', n: m.n, value: m.app + ' ' + m.value }); } });
    owner.ons.a.said({ exp7: 'hello' }); const wait = n => new Promise(r => setTimeout(r, n)), asked = [];
    const taker = run({}, { other: async id => { asked.push(id); return id === 'todo' ? { desk: owner.h.desk } : { why: 'not listed' }; } }), T = taker.ons.a, last = (k, n) => taker.got.filter(g => g[1].exp7 === k && g[1].n === n).map(g => g[1]);
    T.said({ exp7: 'look', app: 'todo', key: 'list', n: 1 }); T.said({ exp7: 'to', app: 'todo', name: 'add', value: 2, n: 1 }); await wait(30); const early = taker.got.length; owner.ons.a.said({ exp7: 'lend', key: 'list' }); owner.ons.a.said({ exp7: 'offer', name: 'add' }); await wait(80);
    C.ok('what is asked before the other app has started waits for it', early === 0 && last('answer', 1).length === 1); C.ok('the answer is of the box that offers it, and says who asked', last('answer', 1)[0].answer === 'made 2', JSON.stringify(last('answer', 1)));
    C.ok('a lent key is heard as it is, and at each change', JSON.stringify(last('lent', 1).map(m => m.value)) === '[[1],[1,2]]', JSON.stringify(last('lent', 1))); C.ok('the app beside is out of sight, all of it', owner.got.some(g => g[0] === 'a' && g[1].exp7 === 'seen' && g[1].seen === false));
    T.said({ exp7: 'to', app: 'todo', name: 'add', value: 'bad', n: 2 }); T.said({ exp7: 'to', app: 'todo', name: 'add', value: 'x'.repeat(1048577), n: 3 }); T.said({ exp7: 'to', app: 'else', name: 'add', n: 4 }); T.said({ exp7: 'to', app: 5, name: 'add', n: 5 }); await wait(60);
    C.ok('what fails there, is too large, or goes to an app that is not listed is answered with why', /no$/.test(last('answer', 2)[0].answer.why) && /1 MB/.test(last('answer', 3)[0].answer.why) && last('answer', 4)[0].answer.why === 'not listed' && last('answer', 5)[0].answer.why === 'not listed' && asked.includes(''));
    T.said({ exp7: 'look', app: 'todo', key: 'own', n: 2 }); T.said({ exp7: 'to', app: 'todo', name: 'wipe', n: 6 }); await wait(5400); C.ok('what is not lent or offered is not given, and that is said', last('lent', 2).length === 1 && last('lent', 2)[0].value === undefined && /does not lend own/.test(last('lent', 2)[0].why) && /offers no wipe/.test(last('answer', 6)[0].answer.why));
    owner.ons.a.said({ exp7: 'to', app: 'made', name: 'x', n: 9 }); await wait(20); C.ok('an app beside another reaches no third', /nothing here reaches/.test(owner.got.find(g => g[1].exp7 === 'answer')[1].answer.why));
    C.ok('only apps named outright count', Ap.uses("exp7.app('a'); exp7 . app( \"b\" ); exp7.app('a').ask(); exp7.app(x); myexp7.apps('c')").join() === 'a,b');
    C.ok('the shell runs only what is listed, never one with no data here, and keeps all that run', /function layoutOther\(r,id\)\{if\(!r\.app\.uses\.includes\(id\)\)return/.test(text) && /if\(d\.none\)return no\("open "/.test(text) && /await LA\.left;const d=await userAppAtlas\(did\)/.test(text));
    C.ok('an app hears what is typed though it listens to no key', /hear\('input'\); hear\('change'\);\s+m\.scripts\.forEach/.test(text)); }
  return C;
}
