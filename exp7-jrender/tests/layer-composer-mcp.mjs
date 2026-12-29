/* Layer composermcp (exp7-composer-mcp step 1, prove the host; Matthew 2026-12-28: "Turn the Exp7 composer into an MCP app"):
 * the composer as a local MCP app. Needs exp7-composer-mcp built first (cd exp7-composer-mcp && npm install && npm run build);
 * this layer fails, saying so, when it is not.
 * - the composer's functions in the app are the lean's own: dist/composer-geometry.js names the lean it came from (sha256), and
 *   every extracted function gives what Exp7Composer gives, on fixed and random boxes, frames and drags;
 * - the screen is one file that loads nothing from outside itself;
 * - the server, over stdio, opens both ways a host can (a 2025-era initialize and a 2026-07-28 server/discover); it lists
 *   open_composer with its ui:// screen, read_layout for the agent, create_layout and save_layout for the screen only; it
 *   serves the screen as text/html;profile=mcp-app; it starts only with a data folder that exists;
 * - layouts: made once and never over, saved only whole and only if the composer's checks pass (a refused save leaves the file
 *   byte for byte), written atomically (no file left beside it), never outside the data folder; a box that fails to read is
 *   left out and named, the rest read (strict fail and carry on);
 * - the screen, run in jsdom against the real server through the SDK's own host side (AppBridge): it connects, opens a layout
 *   that is not there yet and makes it, a drag of the box is saved where the composer's moveBox puts it, Fullscreen asks the
 *   host for fullscreen and the stage grows, Send posts one message into the chat naming the layout and its box, and read_layout
 *   then gives the moved box; a layout with one bad box shows the good one and says which was left out and why.
 * - 0.1.1: a box grabbed again while a save is out, or while the host changes, keeps moving and is saved; a box in the file that
 *   failed to read is still there, as it was, after a save; a screen opened from an old result shows the file as it is now, and
 *   a save made from an older file is refused; a press that moves nothing saves nothing.
 * - 0.2.0 (step 2): boxes added, named, briefed, sized, turned, ordered, grouped, deleted and undone from the screen; a change made on
 *   a file changed elsewhere is run again on it, and only the same thing changed twice is refused; a parked box comes back; Send
 *   skips and names boxes with no brief; a save the host drops waits; reference images; 3,000 random changes of the model.
 * jsdom has no layout engine: the stage's size is given (640 wide), not measured, and pointer events are synthetic. A real
 * host (Claude Desktop) is checked by Matthew on his Mac. Made-up data only. */
import { Checks } from './lib/check.mjs';
import { leanPath, loadLean } from './lib/lean.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MCP_DIR = path.resolve(process.env.EXP7_COMPOSER_MCP || path.join(HERE, '../../exp7-composer-mcp'));

export async function layerComposerMcp() {
  const C = Checks('composermcp');
  const dist = f => path.join(MCP_DIR, 'dist', f);
  const built = ['server.js', 'composer-geometry.js', 'composer.html'].every(f => fs.existsSync(dist(f))) && fs.existsSync(path.join(MCP_DIR, 'node_modules'));
  if (!C.ok('exp7-composer-mcp is installed and built', built, 'run npm install and npm run build in ' + MCP_DIR)) return C;
  const req = createRequire(path.join(MCP_DIR, 'package.json'));
  const imp = async name => import(pathToFileURL(req.resolve(name)).href);

  /* ---- the composer's own functions ---- */
  const leanText = fs.readFileSync(leanPath(), 'utf8'), sha = createHash('sha256').update(leanText).digest('hex');
  const geoText = fs.readFileSync(dist('composer-geometry.js'), 'utf8');
  C.ok('composer-geometry.js was built from this lean (sha256 in its header)', geoText.includes('lean sha256 ' + sha), 'build again: npm run build');
  const { extract } = await import(pathToFileURL(path.join(MCP_DIR, 'build/extract-geometry.mjs')).href);
  const x = extract(leanText);
  const block = /<script data-exp7-shared="composer">([\s\S]*?)<\/script>/.exec(leanText)[1];
  C.ok('each extracted piece is the composer block\'s own text, word for word (' + x.pieces.length + ' pieces)', x.pieces.length === x.kept.length && x.pieces.every(p => block.includes(p.source) && x.code.includes(p.source)), x.pieces.filter(p => !block.includes(p.source)).map(p => p.name).join());
  const g = {}; new Function('globalThis', geoText)(g); const G = g.Exp7ComposerGeometry;
  const W = await loadLean(leanPath()), CO = W.Exp7Composer;
  C.ok('composer version and constants match Exp7Composer', G.VERSION === CO.VERSION && G.MAX === CO.MAX && G.NAME === CO.NAME && G.BRIEF === CO.BRIEF && JSON.stringify(G.BOARD) === JSON.stringify(CO.BOARD) && G.BOX.max === CO.BOX.max);
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const box = () => ({ x: Math.round(rnd() * 2000 - 400), y: Math.round(rnd() * 3000 - 400), w: 1 + Math.round(rnd() * 900), h: 1 + Math.round(rnd() * 900), turn: Math.round(rnd() * 358 - 178) });
  const boards = [{ w: 9, h: 19.5 }, { w: 16, h: 9 }, { w: 1, h: 1 }, { w: 3, h: 4 }];
  let same = 0, differ = [];
  const eq = (name, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) same++; else differ.push(name + ' ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b)); };
  for (let i = 0; i < 400; i++) {
    const b = box(), board = boards[i % 4], v = { name: 'v', layers: [{ id: 'a', name: 'a', box: b, depth: 1 }], board };
    const rect = [rnd() * 40, rnd() * 40, 200 + rnd() * 1000, 200 + rnd() * 800], f = G.frameOf(v, rect);
    eq('frameOf', f, CO.frameOf(v, rect));
    const from = [rnd() * rect[2], rnd() * rect[3]], to = [rnd() * rect[2], rnd() * rect[3]], step = i % 3 === 0 ? 100 : 0;
    eq('moveBox', G.moveBox(b, f, from, to, step), CO.moveBox(b, f, from, to, step));
    eq('scaleBox', G.scaleBox(b, f, i % 4, to, i % 2 === 0, step), CO.scaleBox(b, f, i % 4, to, i % 2 === 0, step));
    eq('turnBox', G.turnBox(b, f, from, to, i % 2 === 0), CO.turnBox(b, f, from, to, i % 2 === 0));
    eq('hitBox', G.hitBox(b, f, from[0], from[1]), CO.hitBox(b, f, from[0], from[1]));
    eq('boardRect', G.boardRect(board), CO.boardRect(board)); eq('newBox', G.newBox(v), CO.newBox(v));
    eq('boxWhy', G.boxWhy(i % 5 === 0 ? Object.assign({}, b, { w: -b.w }) : b), CO.boxWhy(i % 5 === 0 ? Object.assign({}, b, { w: -b.w }) : b));
    const c = box(); eq('apart', G.apart(b, c), CO.apart(b, c));
    const two = [{ id: 'a', box: b, depth: 1 + (i % 2) }, { id: 'b', box: c, depth: 1 }];
    eq('depthWhy', G.depthWhy(two), CO.depthWhy(two)); eq('extent', G.extent(v), CO.extent(v)); eq('snap', G.snap(from[0], 100), CO.snap(from[0], 100));
  }
  eq('boardWhy', [{ w: 9, h: 19.5 }, { w: 0, h: 1 }, { w: 1, h: 11 }, { w: 1, h: 1, x: 1 }].map(G.boardWhy), [{ w: 9, h: 19.5 }, { w: 0, h: 1 }, { w: 1, h: 11 }, { w: 1, h: 1, x: 1 }].map(CO.boardWhy));
  C.ok('the extracted functions give what Exp7Composer gives (' + same + ' cases)', differ.length === 0, differ.slice(0, 3).join('; '));

  /* ---- the screen file ---- */
  const html = fs.readFileSync(dist('composer.html'), 'utf8');
  C.ok('the screen is one file that loads nothing from outside itself', !/<(script|link|img|iframe)[^>]+\b(src|href)\s*=/i.test(html) && !/\bfetch\(|XMLHttpRequest|localStorage\.setItem|indexedDB\.open/.test(html.replace(/<script>\(function \(\) \{\n"use strict";[\s\S]*?Exp7McpApps = [\s\S]*?\}\)\(\);\n<\/script>/, '')));
  C.ok('the screen holds the composer\'s functions built from this lean', html.includes('lean sha256 ' + sha));

  /* ---- the server ---- */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exp7-composer-mcp-')), data = path.join(tmp, 'data'); fs.mkdirSync(data);
  const run = (args) => new Promise(r => { const p = spawn(process.execPath, [dist('server.js'), ...args], { stdio: ['ignore', 'pipe', 'pipe'] }); let err = ''; p.stderr.on('data', d => { err += d; }); p.on('close', code => r({ code, err })); });
  const noDir = await run([]), badDir = await run(['--dir', path.join(tmp, 'nope')]);
  C.ok('the server does not start without --dir, and says why', noDir.code === 1 && /--dir/.test(noDir.err), JSON.stringify(noDir));
  C.ok('the server does not start on a folder that is not there, and says why', badDir.code === 1 && /not a folder that exists/.test(badDir.err), JSON.stringify(badDir));

  /* raw stdio: both openings */
  const raw = () => { const p = spawn(process.execPath, [dist('server.js'), '--dir', data], { stdio: ['pipe', 'pipe', 'inherit'] }); let buf = '', id = 0; const wait = new Map();
    p.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } } });
    return { req: (method, params) => new Promise(r => { const i = ++id; wait.set(i, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i, method, params }) + '\n'); }), note: (method) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n'), end: () => p.stdin.end() }; };
  const old = raw(), init = await old.req('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'test', version: '1' } }); old.note('notifications/initialized');
  C.ok('a 2025-era initialize is served', init.result && init.result.serverInfo.name === 'exp7-composer' && !!init.result.capabilities.tools && !init.result.capabilities.logging, JSON.stringify(init).slice(0, 300));
  const tools = (await old.req('tools/list', {})).result.tools, tool = n => tools.find(t => t.name === n);
  C.ok('tools: open_composer, read_layout, read_image; create_layout, save_layout, add_image', tools.map(t => t.name).sort().join() === 'add_image,create_layout,open_composer,read_image,read_layout,save_layout', tools.map(t => t.name).join());
  C.ok('open_composer shows the ui:// screen', tool('open_composer')._meta.ui.resourceUri === 'ui://exp7-composer/composer.html');
  C.ok('read_layout and read_image are for the agent and the screen; create_layout, save_layout and add_image for the screen only',
    tool('read_image')._meta.ui.visibility.join() === 'model,app' && tool('add_image')._meta.ui.visibility.join() === 'app' && tool('read_layout')._meta.ui.visibility.join() === 'model,app' && tool('create_layout')._meta.ui.visibility.join() === 'app' && tool('save_layout')._meta.ui.visibility.join() === 'app');
  const res = (await old.req('resources/read', { uri: 'ui://exp7-composer/composer.html' })).result.contents[0];
  C.ok('the screen is served as text/html;profile=mcp-app, byte for byte the built file, inline and fullscreen', res.mimeType === 'text/html;profile=mcp-app' && res.text === html && res._meta.ui.availableDisplayModes.join() === 'inline,fullscreen');
  old.end();
  const META = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} };
  const neu = raw(), disc = await neu.req('server/discover', { _meta: META }), tl2 = await neu.req('tools/list', { _meta: META });
  C.ok('a 2026-07-28 server/discover is served, and tools/list after it', !!disc.result && disc.result.supportedVersions.includes('2026-07-28') && tl2.result.tools.length === 6, JSON.stringify(disc).slice(0, 300));
  neu.end();

  /* ---- the screen in jsdom, with the SDK's host side and an MCP client to the real server ---- */
  const { Client } = await imp('@modelcontextprotocol/client'), { StdioClientTransport } = await imp('@modelcontextprotocol/client/stdio');
  const { AppBridge } = await imp('@modelcontextprotocol/ext-apps/app-bridge'), { JSDOM } = await imp('jsdom');
  const client = new Client({ name: 'exp7-test-host', version: '1' }, { capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } } });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [dist('server.js'), '--dir', data] }));
  const call = (name, args) => client.callTool({ name, arguments: args });
  const layoutFile = id => path.join(data, id, 'layout.json');

  /* open: a screen (a jsdom window) bridged to a host (AppBridge) as a sandboxed iframe would be */
  /* (given: the tool result to open with, as a chat opened again gives an old one; got.delay: ms the host's answers take) */
  async function open(id, width, given) {
    const opened = given || await call('open_composer', { layout: id }), got = { messages: [], modes: [], errors: [], delay: 0 };
    const parent = { postMessage(m) { tr.onmessage && tr.onmessage(m); } };
    const tr = { win: null, async start() {}, async close() {}, async send(m) { if (got.delay && m.result) await new Promise(r => setTimeout(r, got.delay)); const w = tr.win; const ev = new w.MessageEvent('message', { data: JSON.parse(JSON.stringify(m)) }); Object.defineProperty(ev, 'source', { value: parent }); w.dispatchEvent(ev); } };
    const bridge = new AppBridge(client, { name: 'exp7-test-host', version: '1' }, { serverTools: {}, message: { text: {} }, updateModelContext: { text: {} } },
      { hostContext: { theme: 'light', displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'], containerDimensions: { width, maxHeight: 800 }, platform: 'desktop' } });
    bridge.onmessage = async p => { got.messages.push(p); return {}; };
    bridge.onrequestdisplaymode = async p => { got.modes.push(p.mode); bridge.setHostContext({ displayMode: p.mode }); return { mode: p.mode }; };
    bridge.oninitialized = () => { bridge.sendToolInput({ arguments: { layout: id } }); bridge.sendToolResult(opened); };
    await bridge.connect(tr);
    const { VirtualConsole } = await imp('jsdom'), vc = new VirtualConsole();
    vc.on('error', (...a) => got.errors.push(a.map(String).join(' ')));
    vc.on('jsdomError', e => got.errors.push('jsdomError ' + e.message + (e.cause ? ': ' + (e.cause.stack || e.cause) : '')));
    const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
      tr.win = w; Object.defineProperty(w, 'parent', { value: parent, configurable: true });
      /* no layout engine: the stage is as wide as its column and 517 tall (700 fullscreen); pointer events are mouse events with an id */
      const P = w.HTMLElement.prototype;
      Object.defineProperty(P, 'clientWidth', { get() { return this.tagName === 'HTML' ? width : this.id === 'stage' ? parseFloat(w.document.getElementById('left').style.width) : 0; } });
      Object.defineProperty(P, 'clientHeight', { get() { return this.id === 'stage' ? parseFloat(this.style.height || (w.document.getElementById('place').hidden ? '517' : '700')) : 0; } });
      P.getBoundingClientRect = function () { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight, right: this.clientWidth, bottom: this.clientHeight }; };
      P.setPointerCapture = function () {};
      w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; /* the SDK's autoResize watches the page with it */
      w.PointerEvent = class extends w.MouseEvent { constructor(t, o) { super(t, o); this.pointerId = (o && o.pointerId) || 1; } };
    } });
    const w = dom.window, $ = s => w.document.querySelector(s);
    got.said = []; new w.MutationObserver(() => got.said.push($('#status').textContent)).observe($('#status'), { childList: true, characterData: true, subtree: true });
    const until = async (cond, what) => { for (let i = 0; i < 300; i++) { if (cond()) return true; await new Promise(r => setTimeout(r, 10)); } C.ok('screen: ' + what, false, 'status: ' + $('#status').textContent + '; it said: ' + got.said.join(' / ').slice(0, 600) + (got.errors.length ? '; page errors: ' + got.errors.join(' | ').slice(0, 600) : '')); return false; };
    /* as in a browser, an element taken off the page hears no more of its pointer */
    const ptr = (el, type, xy) => el.isConnected && el.dispatchEvent(new w.PointerEvent(type, { bubbles: true, clientX: xy[0], clientY: xy[1], pointerId: 1, buttons: type === 'pointerup' ? 0 : 1 }));
    return { w, $, until, ptr, got, bridge, close: () => { dom.window.close(); } };
  }

  const s1 = await open('proof', 640);
  if (await s1.until(() => !s1.$('#make').hidden, 'a layout that is not there offers to make it')) {
    C.ok('screen: it says why the layout did not read', /there is no layout proof/.test(s1.$('#makeWhy').textContent), s1.$('#makeWhy').textContent);
    s1.$('#makeIt').click();
  }
  const Md = (() => { const g = {}; new Function('globalThis', fs.readFileSync(path.join(MCP_DIR, 'screen/model.js'), 'utf8'))(g); return g.Exp7ComposerModel; })();
  /* the stage's size and the artboard's frame in it, and a drag of by pixels without the grid, by the composer's own moveBox */
  const frame = (s, L) => Md.boardFrame(G, L, s.$('#stage').clientWidth, s.$('#stage').clientHeight);
  if (await s1.until(() => /Drag a box/.test(s1.$('#status').textContent), 'Make this layout makes it and shows its box')) {
    const L0 = JSON.parse(fs.readFileSync(layoutFile('proof'), 'utf8')), b0 = L0.boxes[0].box;
    C.ok('the new layout: phone portrait, one box', L0.format === 'exp7-composer-layout/1' && L0.board.w === 9 && L0.board.h === 19.5 && L0.boxes.length === 1 && L0.boxes[0].id === 'box1');
    const el = s1.$('.box'), f = frame(s1, L0);
    C.ok('screen: the box is drawn where the artboard\'s frame puts it', Math.abs(parseFloat(el.style.left) - (f.ox + b0.x * f.s)) < 0.01 && Math.abs(parseFloat(el.style.width) - b0.w * f.s) < 0.01, el.style.cssText);
    s1.$('#snap').click();
    const from = [f.ox + (b0.x + b0.w / 2) * f.s, f.oy + (b0.y + b0.h / 2) * f.s], to = [from[0] + 37, from[1] + 81];
    s1.ptr(el, 'pointerdown', from); s1.ptr(el, 'pointermove', [from[0] + 10, from[1] + 10]); s1.ptr(el, 'pointermove', to); s1.ptr(el, 'pointerup', to);
    const want = CO.moveBox(b0, f, from, to, 0);
    if (await s1.until(() => /^Saved/.test(s1.$('#status').textContent), 'letting go saves the box')) {
      const L1 = JSON.parse(fs.readFileSync(layoutFile('proof'), 'utf8'));
      C.ok('the saved box is where Exp7Composer.moveBox puts it', JSON.stringify(L1.boxes[0].box) === JSON.stringify(want), JSON.stringify(L1.boxes[0].box) + ' vs ' + JSON.stringify(want));
      C.ok('the save left no file beside layout.json', fs.readdirSync(path.join(data, 'proof')).join() === 'layout.json', fs.readdirSync(path.join(data, 'proof')).join());
    }
    s1.$('#mode').click();
    if (await s1.until(() => s1.got.modes.length === 1 && s1.$('#mode').title === 'Back to the chat', 'Fullscreen asks the host and the button turns to Back to the chat')) C.ok('screen: Fullscreen asked for fullscreen, and shows the numbers, the order and grouping', s1.got.modes[0] === 'fullscreen' && !s1.$('#place').hidden && !s1.$('#groups').hidden);
    s1.$('#brief').value = 'A made-up brief'; s1.$('#brief').dispatchEvent(new s1.w.Event('input')); s1.$('#send').click();
    if (await s1.until(() => s1.got.messages.length === 1, 'Send saves the words just typed, then posts a message into the chat')) {
      const m = s1.got.messages[0];
      C.ok('the message is the user\'s, naming the layout and the box to build, and pointing to read_layout', m.role === 'user' && m.content.length === 1 && m.content[0].text === 'The Exp7 composer sent layout proof (proof). To build: box1. Read it with read_layout.', JSON.stringify(m));
      const r = await call('read_layout', { layout: 'proof' });
      C.ok('the agent\'s read_layout then gives the moved box and its brief', JSON.stringify(r.structuredContent.layout.boxes[0].box) === JSON.stringify(want) && r.structuredContent.layout.boxes[0].brief === 'A made-up brief' && r.structuredContent.failed.length === 0, JSON.stringify(r.structuredContent));
    }
  }
  s1.close();

  /* strict fail and carry on: a layout with one good box and one bad one */
  fs.mkdirSync(path.join(data, 'mixed'));
  const good = { id: 'good', name: 'Good', box: { x: 100, y: 100, w: 300, h: 300, turn: 0 }, depth: 1, brief: 'made-up' };
  const mixed = { format: 'exp7-composer-layout/1', id: 'mixed', name: 'Mixed', board: { w: 9, h: 19.5 }, boxes: [good, { id: 'bad', name: 'Bad', box: { x: 0, y: 0, w: 0, h: 10, turn: 0 }, depth: 1, brief: '' }] };
  fs.writeFileSync(layoutFile('mixed'), JSON.stringify(mixed));
  const rm = await call('read_layout', { layout: 'mixed' });
  C.ok('a bad box is left out and named with why; the good one reads', rm.structuredContent.layout.boxes.map(b => b.id).join() === 'good' && rm.structuredContent.failed.length === 1 && rm.structuredContent.failed[0].box === 'bad' && /w and h are above 0/.test(rm.structuredContent.failed[0].why), JSON.stringify(rm.structuredContent));
  const s2 = await open('mixed', 390);
  if (await s2.until(() => /Left out: box bad/.test(s2.$('#status').textContent), 'a layout with a bad box shows the rest and says what was left out')) C.ok('screen: only the good box is drawn', [...s2.w.document.querySelectorAll('.box')].map(e => e.dataset.id).join() === 'good');
  s2.close();

  /* saves: whole or not at all (on a layout of their own, made through the tool) */
  const made = await call('create_layout', { layout: 'saves', name: 'Saves' });
  C.ok('create_layout makes a layout with a phone portrait artboard and one box', !made.isError && made.structuredContent.layout.boxes.length === 1, JSON.stringify(made).slice(0, 300));
  const before = fs.readFileSync(layoutFile('saves'));
  const L = JSON.parse(before), saveBad = async (why, f) => { const c = JSON.parse(JSON.stringify(L)); f(c); const r = await call('save_layout', { layout: c, rev: made.structuredContent.rev }); C.ok('save refused: ' + why, r.isError === true && fs.readFileSync(layoutFile('saves')).equals(before), JSON.stringify(r).slice(0, 200)); };
  await saveBad('a box with no size', c => { c.boxes[0].box.w = 0; });
  await saveBad('a box turned past 180', c => { c.boxes[0].box.turn = 181; });
  await saveBad('an extra field', c => { c.boxes[0].colour = 'red'; });
  await saveBad('a box id twice', c => { c.boxes.push(Object.assign({}, c.boxes[0])); });
  await saveBad('two boxes overlapping on one depth', c => { c.boxes.push(Object.assign({}, c.boxes[0], { id: 'box2' })); });
  await saveBad('an artboard 11 times as tall as wide', c => { c.board = { w: 1, h: 11 }; });
  await saveBad('a brief over 2000 characters', c => { c.boxes[0].brief = 'x'.repeat(2001); });
  await saveBad('another format', c => { c.format = 'exp7-view-draft/6'; });
  const esc = await call('save_layout', { layout: Object.assign({}, L, { id: '..' }), rev: made.structuredContent.rev }), esc2 = await call('read_layout', { layout: 'a/../../etc' });
  C.ok('ids that would leave the data folder are refused', esc.isError === true && esc2.isError === true);
  fs.symlinkSync(tmp, path.join(data, 'linked'));
  const ln = await call('read_layout', { layout: 'linked' });
  C.ok('a layout folder that is a link is refused', ln.isError === true && /not a plain folder/.test(ln.content[0].text), JSON.stringify(ln));
  const again = await call('create_layout', { layout: 'saves', name: 'Again' });
  C.ok('making a layout that is there already is refused and writes nothing', again.isError === true && fs.readFileSync(layoutFile('saves')).equals(before));
  const okSave = await call('save_layout', { layout: Object.assign({}, L, { name: 'Renamed' }), rev: made.structuredContent.rev });
  C.ok('a good save is written and read back', !okSave.isError && JSON.parse(fs.readFileSync(layoutFile('saves'), 'utf8')).name === 'Renamed' && fs.readdirSync(path.join(data, 'saves')).join() === 'layout.json');

  /* ---- 0.1.1: the faults found in a real Chrome on 2026-12-28 ---- */
  const readFile = id => JSON.parse(fs.readFileSync(layoutFile(id), 'utf8')), rest = ms => new Promise(r => setTimeout(r, ms));
  const mid = el => [parseFloat(el.style.left) + parseFloat(el.style.width) / 2, parseFloat(el.style.top) + parseFloat(el.style.height) / 2];
  const ready = async (id, given) => { const s = await open(id, 640, given); await s.until(() => s.$('.box'), id + ' shows its box'); await rest(60); s.$('#snap').click(); return s; };
  const pull = (s, by) => { const el = s.$('.box'), a = mid(el), b = [a[0] + by, a[1] + by]; s.ptr(el, 'pointerdown', a); s.ptr(el, 'pointermove', b); s.ptr(el, 'pointerup', b); };
  /* what a box is after drags of by pixels each, by the composer's own moveBox on a stage as wide as a 640 px screen gives it */
  const moved = (L, bys) => bys.reduce((l, by) => { const f = Md.boardFrame(G, l, Math.round(485 * 9 / 19.5) + 32, 517), b = l.boxes[0]; return Object.assign({}, l, { boxes: [Object.assign({}, b, { box: CO.moveBox(b.box, f, [0, 0], [by, by], 0) })] }); }, L).boxes[0].box;
  const near = (a, b) => Math.abs(a.x - b.x) < 0.1 && Math.abs(a.y - b.y) < 0.1;

  await call('create_layout', { layout: 'slow', name: 'Slow' });
  const s3 = await ready('slow'), l3 = readFile('slow'); s3.got.delay = 80;
  pull(s3, 20);
  { const el = s3.$('.box'), a = mid(el); s3.ptr(el, 'pointerdown', a); s3.ptr(el, 'pointermove', [a[0] + 5, a[1] + 5]); await rest(250); /* the first save is answered with the box held */
    s3.ptr(el, 'pointermove', [a[0] + 15, a[1] + 15]); s3.ptr(el, 'pointerup', [a[0] + 15, a[1] + 15]); await rest(250); }
  C.ok('a box grabbed again before the last save is answered moves, and is saved', near(readFile('slow').boxes[0].box, moved(l3, [20, 15])), JSON.stringify(readFile('slow').boxes[0].box) + ' vs ' + JSON.stringify(moved(l3, [20, 15])));
  pull(s3, -10); await rest(250);
  C.ok('...and the box still moves after it', near(readFile('slow').boxes[0].box, moved(l3, [20, 15, -10])), JSON.stringify(readFile('slow').boxes[0].box));
  pull(s3, 4); pull(s3, 4); pull(s3, 4); await rest(500);
  C.ok('...three quick drags, saves still out, all count', near(readFile('slow').boxes[0].box, moved(l3, [20, 15, -10, 4, 4, 4])), JSON.stringify(readFile('slow').boxes[0].box));
  s3.got.delay = 0; const l4 = readFile('slow');
  { const el = s3.$('.box'), a = mid(el); s3.ptr(el, 'pointerdown', a); s3.ptr(el, 'pointermove', [a[0] + 5, a[1] + 5]); s3.bridge.setHostContext({ theme: 'dark', displayMode: 'inline', availableDisplayModes: ['inline', 'fullscreen'] }); await rest(60);
    s3.ptr(el, 'pointermove', [a[0] + 12, a[1] + 12]); s3.ptr(el, 'pointerup', [a[0] + 12, a[1] + 12]); await rest(100); }
  C.ok('a host that changes its theme while a box is held does not stop the drag', near(readFile('slow').boxes[0].box, moved(l4, [12])), JSON.stringify(readFile('slow').boxes[0].box));
  { const at = fs.statSync(layoutFile('slow')).ino; pull(s3, 0); await rest(100); C.ok('a press that moves nothing saves nothing', fs.statSync(layoutFile('slow')).ino === at); }
  s3.close();

  /* a box that failed to read stays in the file: the broken one, one with no id, and a second box of one id */
  const broken = { id: 'bad', name: 'Bad', box: { x: 0, y: 0, w: 'wide', h: 10, turn: 0 }, depth: 2, brief: 'a brief worth keeping' }, twin = Object.assign({}, good, { brief: 'the second good' });
  fs.mkdirSync(path.join(data, 'kept')); fs.writeFileSync(layoutFile('kept'), JSON.stringify(Object.assign({}, mixed, { id: 'kept', boxes: [broken, good, 'not a box', twin] })));
  const s4 = await ready('kept'); pull(s4, 10); await s4.until(() => /Saved/.test(s4.$('#status').textContent), 'a layout with boxes left out saves');
  const k = readFile('kept').boxes;
  C.ok('a save keeps every box that failed to read, in its place and as it was', k.length === 4 && JSON.stringify([k[0], k[2], k[3]]) === JSON.stringify([broken, 'not a box', twin]) && k[1].id === 'good' && k[1].box.x !== good.box.x && k[1].brief === 'made-up', JSON.stringify(k));
  C.ok('...and the screen still says which were left out', /Left out: box bad/.test(s4.$('#status').textContent), s4.$('#status').textContent);
  s4.close();

  /* a chat opened again: the old result, then the file as it is now */
  await call('create_layout', { layout: 'older', name: 'Older' });
  const first = await call('open_composer', { layout: 'older' }), newer = readFile('older'); newer.boxes[0].brief = 'written later'; newer.boxes[0].box.x = 40;
  await call('save_layout', { layout: newer, rev: first.structuredContent.rev });
  const s5 = await ready('older', first); pull(s5, 10); await rest(100);
  C.ok('a chat opened again shows the layout as it is now, and a drag there keeps what came later', readFile('older').boxes[0].brief === 'written later' && near(readFile('older').boxes[0].box, moved(newer, [10])), JSON.stringify(readFile('older').boxes[0]));
  /* the file changes under an open screen: what is changed there and what is changed here are both kept; the same thing changed on
   * both sides stays as it is in the file, and the screen says so */
  const mine = readFile('older'); mine.boxes[0].brief = 'written elsewhere'; fs.writeFileSync(layoutFile('older'), JSON.stringify(mine));
  pull(s5, 10); await rest(150);
  C.ok('a drag on a layout whose brief was changed elsewhere keeps both', readFile('older').boxes[0].brief === 'written elsewhere' && near(readFile('older').boxes[0].box, moved(mine, [10])), JSON.stringify(readFile('older').boxes[0]));
  const theirs = readFile('older'); theirs.boxes[0].box.x = 5; fs.writeFileSync(layoutFile('older'), JSON.stringify(theirs)); const bytes = fs.readFileSync(layoutFile('older'));
  pull(s5, 10); await rest(150);
  C.ok('a drag of a box moved elsewhere is refused, says so, and leaves the file byte for byte', fs.readFileSync(layoutFile('older')).equals(bytes) && /Not saved: Box 1 was moved elsewhere/.test(s5.$('#status').textContent), s5.$('#status').textContent);
  pull(s5, 10); await rest(150);
  C.ok('...and the next drag, from where it is now, is saved', near(readFile('older').boxes[0].box, moved(theirs, [10])), JSON.stringify(readFile('older').boxes[0]));
  const word = (s, t) => { s.$('#brief').value = t; s.$('#brief').dispatchEvent(new s.w.Event('input')); };
  const other = readFile('older'); other.boxes[0].brief = 'their words'; fs.writeFileSync(layoutFile('older'), JSON.stringify(other));
  word(s5, 'my words'); await rest(800);
  C.ok('a brief changed on both sides stays as in the file, and the words typed stay in the field', readFile('older').boxes[0].brief === 'their words' && s5.$('#brief').value === 'my words' && /was changed elsewhere/.test(s5.$('#status').textContent), s5.$('#status').textContent);
  word(s5, 'my words, again'); await rest(800);
  C.ok('...and typing on puts them in its place', readFile('older').boxes[0].brief === 'my words, again', readFile('older').boxes[0].brief);
  s5.close();
  const none = await call('save_layout', { layout: newer }).catch(e => ({ isError: true, e }));
  C.ok('a save that names no file it was made from is refused', none.isError === true && readFile('older').boxes[0].brief === 'my words, again');

  /* ---- 0.2.0, step 2: every box edited ---- */
  await call('create_layout', { layout: 'many', name: 'Many' });
  const s6 = await ready('many'), press = id => s6.$(id).click(), set = (id, v, ev) => { s6.$(id).value = v; s6.$(id).dispatchEvent(new s6.w.Event(ev)); }, now = () => readFile('many');
  const row = t => [...s6.w.document.querySelectorAll('#list button.pick')].find(b => b.textContent === t);
  s6.bridge.setHostContext({ displayMode: 'fullscreen' }); await rest(30);
  press('#add'); set('#boxName', 'Second', 'input'); s6.$('#boxName').dispatchEvent(new s6.w.Event('blur')); await rest(150);
  C.ok('Add box puts a box in front, picked and named', now().boxes.map(b => b.name + ' ' + b.depth).join() === 'Second 2,Box 1 1', JSON.stringify(now().boxes));
  set('#nw', '300', 'change'); await rest(80); set('#nturn', '45', 'change'); await rest(80); const b2 = now().boxes[0].box;
  set('#nh', 'tall', 'change'); await rest(80);
  C.ok('numbers set its size and turn; one that is no number changes nothing', b2.w === 300 && b2.turn === 45 && JSON.stringify(now().boxes[0].box) === JSON.stringify(b2) && /not a number/.test(s6.$('#status').textContent), JSON.stringify(now().boxes[0].box));
  press('#backward'); await rest(80); const back1 = now().boxes.map(b => b.id).join(); press('#forward'); await rest(80);
  C.ok('Send backward and Bring forward change the order', back1 === 'box1,box2' && now().boxes.map(b => b.id).join() === 'box2,box1');
  press('#group'); row('Box 1').click(); await rest(80); set('#boxName', 'Pair', 'input'); await rest(750);
  C.ok('Group with makes a group, picked and named', JSON.stringify(now().groups) === '[{"id":"group1","name":"Pair"}]' && now().boxes.every(b => b.group === 'group1'), JSON.stringify(now()));
  const g0 = now().boxes.map(b => b.box.x); { const el = s6.$('.box[data-id=box1]'), a = mid(el); s6.ptr(el, 'pointerdown', a); s6.ptr(el, 'pointermove', [a[0] + 20, a[1]]); s6.ptr(el, 'pointerup', [a[0] + 20, a[1]]); await rest(100); }
  C.ok('...which moves as one', now().boxes.every((b, i) => Math.abs((b.box.x - g0[i]) - (now().boxes[0].box.x - g0[0])) < 0.05 && b.box.x > g0[i]), JSON.stringify(now().boxes.map(b => b.box.x)));
  press('#remove'); await rest(100); const none6 = now().boxes.length; press('#undo'); await rest(100);
  C.ok('Delete group deletes its boxes, and Undo puts them and the group back', none6 === 0 && now().boxes.length === 2 && now().groups.length === 1, JSON.stringify(now()));
  row('Pair (group)').click(); press('#group'); await rest(100);
  C.ok('Ungroup leaves the boxes and no group', now().boxes.length === 2 && !('groups' in now()) && now().boxes.every(b => !('group' in b)), JSON.stringify(now()));
  row('Box 1').click(); set('#nx', '-900', 'change'); await rest(100); const bringBack = [...s6.w.document.querySelectorAll('#list button')].find(b => b.textContent === 'Bring back'), w0 = s6.$('#board').style.width;
  C.ok('a box parked off the artboard offers Bring back, and the artboard keeps its size', !!bringBack && s6.$('#board').style.width === w0);
  if (bringBack) { bringBack.click(); await rest(100); C.ok('...which puts it just on the artboard', now().boxes.find(b => b.id === 'box1').box.x === 0, JSON.stringify(now().boxes)); }
  set('#brief', 'only this one', 'input'); await rest(750); const n6 = s6.got.messages.length; press('#send'); await s6.until(() => s6.got.messages.length > n6, 'Send posts');
  C.ok('Send goes with boxes that have no brief, and names them as skipped', s6.got.messages[n6].content[0].text === 'The Exp7 composer sent layout many (Many). To build: box1. Skipped, with no brief: box2. Read it with read_layout.' && /Skipped, with no brief: Second/.test(s6.$('#status').textContent), JSON.stringify(s6.got.messages[n6]));
  /* the host stops passing saves on: the changes wait, and Try again saves them */
  const pass = s6.bridge.oncalltool; s6.bridge.oncalltool = async () => { throw new Error('no link'); };
  set('#brief', 'kept while the link is down', 'input'); await rest(750); const down = s6.$('#status').textContent, offer = !s6.$('#again').hidden, held = now().boxes.find(b => b.id === 'box1').brief;
  s6.bridge.oncalltool = p => client.callTool(p); press('#again'); await rest(150);
  C.ok('a save the host does not pass on waits, says so, and Try again saves it', /Not saved yet/.test(down) && offer && held === 'only this one' && now().boxes.find(b => b.id === 'box1').brief === 'kept while the link is down' && s6.$('#again').hidden, down);
  C.ok('no error on the page', s6.got.errors.length === 0, s6.got.errors.join(' | ').slice(0, 400));
  s6.close();

  /* reference images: kept in the box's folder by what they are */
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const im = await call('add_image', { layout: 'many', box: 'box1', data: png.toString('base64') }), nm = im.structuredContent && im.structuredContent.image, L6 = await call('read_layout', { layout: 'many' });
  const withIm = JSON.parse(JSON.stringify(L6.structuredContent.layout)); withIm.boxes.find(b => b.id === 'box1').images = [nm];
  const si = await call('save_layout', { layout: withIm, rev: L6.structuredContent.rev }), ri = await call('read_image', { layout: 'many', box: 'box1', image: nm });
  C.ok('an image is kept under its box, listed by the layout, and read back byte for byte', !si.isError && fs.readFileSync(path.join(data, 'many', 'box1', 'images', nm)).equals(png) && ri.content[0].type === 'image' && ri.content[0].data === png.toString('base64') && ri.content[0].mimeType === 'image/png', JSON.stringify([im, si]).slice(0, 300));
  const badIm = await Promise.all([call('add_image', { layout: 'many', box: 'box1', data: Buffer.from('<svg/>').toString('base64') }), call('add_image', { layout: 'many', box: '..', data: png.toString('base64') }), call('add_image', { layout: 'many', box: 'box1', data: Buffer.concat([png, Buffer.alloc(1048576)]).toString('base64') }),
    call('read_image', { layout: 'many', box: 'box1', image: '../../layout.json' }), call('read_image', { layout: 'many', box: 'box2', image: nm })]);
  fs.symlinkSync(tmp, path.join(data, 'many', 'box2')); const linkIm = await call('add_image', { layout: 'many', box: 'box2', data: png.toString('base64') });
  C.ok('what is no image, too big, or outside the box\'s folder is refused', badIm.every(x => x.isError === true) && linkIm.isError === true);

  /* the model alone: 3,000 random changes, each layout it gives passes the server's own check, and undo gives back the one before */
  { const { Layouts } = await import(pathToFileURL(dist('layouts.js')).href), LS = new Layouts(G, data), pickOf = a => a[Math.floor(rnd() * a.length)], wrong = []; let l = readFile('saves'), did = 0;
    for (let i = 0; i < 3000; i++) {
      const ids = l.boxes.map(b => b.id), id = pickOf(ids), g = l.groups && pickOf(l.groups), k = Math.floor(rnd() * 10), b = l.boxes.find(x => x.id === id);
      const op = !b || k === 0 && ids.length < 12 ? Md.added(G, l, []) : k === 1 ? { do: 'remove', ids: [id] } : k === 2 ? { do: 'order', id, by: rnd() < 0.5 ? -1 : 1 } : k === 3 && g ? { do: 'order', group: g.id, by: rnd() < 0.5 ? -1 : 1 } :
        k === 4 ? { do: 'group', ids: [id, pickOf(ids)], group: g && rnd() < 0.5 ? g : Md.newGroup(l) } : k === 5 && g ? { do: 'ungroup', group: g.id } : k === 6 ? { do: 'leave', id } : k === 7 ? { do: 'text', id, field: 'brief', was: b.brief, to: 'b' + i } : { do: 'move', boxes: [{ id, was: b.box, to: Object.assign({}, box(), { w: 50 + rnd() * 400 }) }] };
      const n = Md.run(G, l, op); if (typeof n === 'string') continue; if (n !== l) did++;
      const c = LS.check(n, 'saves'); if (!c.ok || c.value.failed.length) { wrong.push(op.do + ': ' + (c.ok ? c.value.failed[0].why : c.why)); break; }
      if (!Md.same(Md.run(G, n, { do: 'restore', was: n, to: l }), l)) { wrong.push('undo of ' + op.do); break; }
      l = n;
    }
    C.ok('random changes always give a layout the server takes, and undo gives back the one before (' + did + ' changes)', wrong.length === 0 && did > 2000, wrong.join('; ')); }

  await client.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  return C;
}
