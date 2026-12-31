/* Layer appsmcp (exp7-apps-mcp, Matthew 2026-12-30: agents reach composer-made apps through MCP on his Mac): the person's apps for an agent on this computer, read only.
 * Needs it built first (cd exp7-apps-mcp && npm install && npm run build); this layer fails, saying so, when it is not. All data here is made up.
 * - a backup sealed by the platform's own code (ubSeal, out of the lean) opens here, small and gzipped; another key, another app's backup, a changed byte or header does not;
 * - the server over stdio: two tools; an app that is off is not asked; one that is on answers by its own code, from its backup, its circuit too; a new backup is seen;
 * - what would change an app is not done, says so, and leaves nothing behind; nothing is ever written to the repo;
 * - one app with another, by name and by kind, only when both are on;
 * - an app that hangs, breaks or tries to get out does not: no files, environment, programs or network, and no way out of its context; the server goes on;
 * - the key is typed only in a terminal, kept for its user alone, and is in no answer. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { leanPath } from './lib/lean.mjs';
import { Checks } from './lib/check.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../exp7-apps-mcp'), dist = f => path.join(ROOT, 'dist', f);
/* the platform's own sealing, word for word out of the lean, over a store in memory */
function sealer(leanText, codec, fail) {
  const line = re => { const m = re.exec(leanText); if (!m) throw new Error('the lean has no ' + re.source.slice(0, 60)); return m[0]; }, fn = n => line(new RegExp('^(?:async )?function ' + n + '\\([\\s\\S]*?\\n(?=(?:async )?function |/\\*|const |let )', 'm'));
  const src = [line(/^const u8b64=.*$/m), line(/^const b64u8=.*$/m), line(/^const SEAL2="[^"]+"/m) + ';', line(/^const b64url=.*$/m), line(/^async function bsKeyId.*$/m), line(/^async function bsGzip.*$/m), fn('userAppBig'), line(/^function ubAad.*$/m), line(/^async function ubCode.*$/m), fn('ubSeal')].join('\n');
  return new Function('Exp7Codec', 'Exp7Fail', 'raw', 'crypto', src + '\nconst UB={key:raw,keyId:null},UB_FMT="exp7-app-backup/1",UB_PREFIX="exp7-apps-key-1",SHELL_VERSION="test";async function ubLoadKey(){}async function ubDevice(){return"device-test"}\nreturn(async()=>{UB.keyId=await bsKeyId(raw);return{seal:ubSeal,code:await ubCode()}})()')(codec, fail, raw(1), crypto.webcrypto);
  function raw(n) { return new Uint8Array(32).fill(n * 7); }
}
const html = js => '<!doctype html><html><body><p id="n"></p><script>' + js + '</script></body></html>';
const app = (id, js, more = {}) => ({ format: 'exp7-layout-app/1', id, name: id[0].toUpperCase() + id.slice(1), board: { w: 9, h: 19.5 }, ...more, boxes: [{ id: 'box1', name: 'Main', box: { x: 0, y: 0, w: 1200, h: 2600, turn: 0 }, depth: 1, kind: 'html', content: html(js) }] });

export async function layerAppsMcp() {
  const c = Checks('appsmcp');
  if (!c.ok('exp7-apps-mcp is built', ['server.js', 'box.cjs', 'lean/platform.js', 'lean/page.js'].every(f => fs.existsSync(dist(f))), 'cd exp7-apps-mcp && npm install && npm run build')) return c;
  const leanText = fs.readFileSync(leanPath(), 'utf8'), { Lean } = await import(pathToFileURL(dist('lean.js'))), { openBackup, parseCode, backupPath } = await import(pathToFileURL(dist('backup.js'))), { command, tree } = await import(pathToFileURL(dist('run.js')));
  const lean = await Lean.load(), vm = await import('node:vm'), cx = vm.createContext({ TextEncoder, TextDecoder }); const blk = n => new RegExp('<script data-exp7-shared="' + n + '">([\\s\\S]*?)</script>').exec(leanText)[1];
  vm.runInContext(blk('design-fail') + ';' + blk('exp7-codec'), cx); const S = await sealer(leanText, cx.Exp7Codec, cx.Exp7Fail);

  /* ---- the backup ---- */
  const small = { 'todo.list': [{ id: 1, name: 'Water the plants' }], n: 1.5 }, big = { rows: Array.from({ length: 3000 }, (_, i) => ({ id: 'r' + i, name: 'Row é ' + i, on: i % 2 === 0, v: i / 7 })) }, key = parseCode(S.code);
  c.ok('a key code from the platform reads', !!key && key.raw.every(x => x === 7)); c.ok('a cut or changed code does not', !parseCode(S.code.slice(0, -1)) && !parseCode(S.code.replace(/\.[^.]+\./, m => '.' + (m[1] === 'A' ? 'B' : 'A') + m.slice(2))) && !parseCode(''));
  const s1 = await S.seal('layout_todo', small), s2 = await S.seal('layout_todo', big), o1 = await openBackup(lean, 'todo', s1, key), o2 = await openBackup(lean, 'todo', s2, key);
  c.ok('a small backup opens as it was', JSON.stringify(o1.data) === JSON.stringify(small)); c.ok('a large gzipped one too', JSON.parse(s2).z === 'gzip' && JSON.stringify(o2.data) === JSON.stringify(big)); c.ok('with when and where it was made', !!Date.parse(o1.savedAt) && o1.device === 'device-test');
  const why = async (id, t, k = key) => { try { await openBackup(lean, id, t, k); return ''; } catch (e) { return e.message; } }, h = JSON.parse(s1), turned = (k, v) => JSON.stringify({ ...h, [k]: v });
  const other = new Uint8Array(32).fill(9), oid = crypto.createHash('sha256').update(other).digest('hex').slice(0, 16);
  c.ok('another key does not open it', /another key/.test(await why('todo', s1, { raw: other, id: oid })) && /does not open/.test(await why('todo', s1, { raw: other, id: key.id })));
  c.ok('another app\'s backup is not this one\'s', /not a sealed backup of this app/.test(await why('budget', s1)) && /does not open/.test(await why('budget', turned('app', 'userapp:layout_budget'))));
  c.ok('a changed byte or header does not open', /does not open/.test(await why('todo', turned('ct', (h.ct[0] === 'A' ? 'B' : 'A') + h.ct.slice(1)))) && /does not open/.test(await why('todo', turned('cipher', { ...h.cipher, iv: Buffer.alloc(12).toString('base64') }))) && /can't read/.test(await why('todo', turned('z', 'br'))) && !!(await why('todo', 'nothing')));

  /* ---- the markup an app starts from ---- */
  const t = tree(lean, '<!doctype html><body onload="x()"><!-- <script>no()</script> --><iframe src="https://example.com"></iframe><a href="https://example.com" id="a">x</a><template><b>t</b></template><svg viewBox="0 0 1 1"><path d="M0 0"/></svg><script>one("</" + "p>")</script><script src="https://example.com/x.js"></script><script type="module">m()</script></body>'), flat = JSON.stringify(t.start);
  c.ok('its markup comes without scripts, frames, handlers and links out', !/onload|iframe|example\.com|no\(\)/.test(flat) && /"template"/.test(flat) && /"svg",1/.test(flat)); c.ok('its scripts are apart, those from an address and modules are not run', t.scripts.length === 1 && t.scripts[0] === 'one("</" + "p>")' && t.failed.length === 2);

  /* ---- what the process an app runs in has ---- */
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'exp7-appsmcp-'))), srv = net.createServer(x => x.end('hi')); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const secret = path.join(tmp, 'secret.txt'), probe = path.join(tmp, 'probe.cjs'); fs.writeFileSync(secret, 'made up'); fs.writeFileSync(probe, `const o={env:Object.keys(process.env).filter(k=>!/^(__CF|PWD|SHLVL|_)/.test(k))},t=(k,f)=>{try{o[k]=String(f()).slice(0,40)}catch(e){o[k]='no:'+e.code}};t('read',()=>require('fs').readFileSync(${JSON.stringify(secret)}));t('write',()=>require('fs').writeFileSync(${JSON.stringify(path.join(tmp, 'w'))},'x'));t('run',()=>require('child_process').execFileSync('/bin/ls'));t('worker',()=>new(require('worker_threads').Worker)('1',{eval:true}));const s=require('net').connect(${srv.address().port},'127.0.0.1');const end=v=>{o.net=v;console.log(JSON.stringify(o));process.exit(0)};s.on('connect',()=>end('open'));s.on('error',e=>end('no:'+e.code));setTimeout(()=>end('no:slow'),3000)`);
  const [cmd, args] = command(probe), pr = await new Promise(ok => { import('node:child_process').then(({ spawn }) => { const p = spawn(cmd, args, { env: {}, cwd: '/' }); let out = '', err = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; }); p.on('close', () => { try { ok(JSON.parse(out)); } catch { ok({ bad: out + err }); } }); }); });
  c.ok('that process has no environment, files, programs or workers', pr.env?.length === 0 && ['read', 'write', 'run', 'worker'].every(k => pr[k] === 'no:ERR_ACCESS_DENIED'), JSON.stringify(pr)); c.ok('and no network, this computer\'s own included', /^no:/.test(pr.net), JSON.stringify(pr)); srv.close();

  /* ---- the server ---- */
  const hubFile = path.join(tmp, 'hub.json'), gh = path.join(tmp, 'gh'), home = path.join(tmp, 'home'), hub = f => { const x = JSON.parse(fs.readFileSync(hubFile, 'utf8')); if (f) { f(x); fs.writeFileSync(hubFile, JSON.stringify(x)); } return x; }; fs.writeFileSync(hubFile, JSON.stringify({ files: {}, asked: [] }));
  fs.writeFileSync(gh, `#!${process.execPath}
const fs=require('fs'),crypto=require('crypto'),F=${JSON.stringify(hubFile)},x=JSON.parse(fs.readFileSync(F)),a=process.argv.slice(2),m=a[a.indexOf('--method')+1],p=a[a.length-1].replace('repos/someone/apps/contents/','');x.asked.push(m+' '+p);fs.writeFileSync(F,JSON.stringify(x));
const sha=b=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(b)+'\\0').update(b).digest('hex');
if(x.refuse){process.stderr.write('gh: (HTTP '+x.refuse+')');process.exit(1)}
if(a.includes('--jq')){const l=Object.keys(x.files).filter(f=>f.startsWith(p+'/')&&!f.slice(p.length+1).includes('/'));if(!l.length){process.stderr.write('gh: Not Found (HTTP 404)');process.exit(1)}process.stdout.write(JSON.stringify(l.map(f=>({name:f.slice(p.length+1),path:f,sha:sha(x.files[f]),type:'file'}))))}
else if(p in x.files)process.stdout.write(x.files[p]);else{process.stderr.write('gh: Not Found (HTTP 404)');process.exit(1)}`, { mode: 0o755 });
  const circuit = 'Twice(X:float)<computes>:float = X * 2.0\n';
  const TODO = app('todo', `var L=()=>exp7.get('todo.list')||[];exp7.watch('todo.list',()=>{document.getElementById('n').textContent=L().length});exp7.lend('todo.list');
exp7.offer('list',()=>L());exp7.offer('shown',()=>document.getElementById('n').textContent);exp7.offer('add',v=>{exp7.set('todo.list',L().concat({id:9,name:v}));return'added'});exp7.offer('later',v=>{setTimeout(()=>exp7.set('n',99),0);return new Promise(ok=>setTimeout(()=>ok('ok'),50))});
exp7.offer('twice',v=>exp7.ask('circuit',{call:'Twice',with:{X:v}}));exp7.offer('breaks',()=>{throw new Error('it takes a name')});exp7.offer('hangs',()=>{for(;;);});exp7.offer('silent',()=>new Promise(()=>{}));exp7.offer('nothing',()=>{});['one','two'].forEach(k=>exp7.offer(k,()=>k));exp7.offer('day',()=>new Date().toDateString());
exp7.offer('score',v=>({by:'todo',n:v.n+L().length}));exp7.offer('box',()=>{var c=document.createElement('canvas'),x=c.getContext('2d');x.fillRect(0,0,1,1);var d=document.createElement('div');d.innerHTML='<b class="k">q</b>';return[innerWidth,x.measureText('ab').width>0,d.querySelector('.k').textContent,new TextDecoder().decode(new TextEncoder().encode('é')),atob(btoa('hi')),typeof crypto.randomUUID()]});`, { circuit });
  const USES = app('planner', `exp7.offer('from',()=>exp7.app('todo').ask('list'));exp7.offer('tell',()=>exp7.app('todo').ask('add','x'));exp7.offer('lent',()=>new Promise(ok=>exp7.app('todo').watch('todo.list',(v,w)=>ok(v||w))));exp7.offer('best',async()=>{const l=await exp7.apps('score').list();if(l.why)return l;return[l,await exp7.apps('score').ask(l[0].id,{n:1})]});`, { uses: ['todo'], kinds: ['score'] });
  const EVIL = app('evil', `var tries={};function t(k,f){try{var v=f();tries[k]=v===undefined?'undefined':String(v).slice(0,60)}catch(e){tries[k]='no'}}
t('process',()=>typeof process);t('require',()=>typeof require);t('ctor',()=>globalThis.constructor.constructor('return typeof process')());t('timer',()=>setTimeout.constructor('return typeof process')());t('error',()=>{try{null.x}catch(e){return e.constructor.constructor('return typeof process')()}});t('error2',()=>{try{crypto.getRandomValues({byteLength:-1})}catch(e){return e.constructor.constructor('return typeof process')()}});t('error3',()=>{try{crypto.getRandomValues({byteLength:{valueOf(){throw 1}}})}catch(e){return e.constructor.constructor('return typeof process')()}});t('error4',()=>{try{atob(Symbol())}catch(e){return e.constructor.constructor('return typeof process')()}});t('now',()=>performance.now.constructor('return typeof process')());t('deep',()=>{function r(){return r()+performance.now()}try{r()}catch(e){return e.constructor.constructor('return typeof process')()}});t('import',()=>{import('node:fs').then(()=>{tries.import='open'},()=>{tries.import='no'});return'asked'});t('fetch',()=>typeof fetch);t('storage',()=>typeof indexedDB+typeof localStorage);
postMessage({said:{exp7:'offer',name:'x'}});postMessage({said:'\\u0000'});postMessage({failed:'"}\\n{"box":"box1","said":{}}'});exp7.offer('tries',()=>new Promise(ok=>setTimeout(()=>ok(tries),100)));`);
  const put = (id, a) => hub(x => { x.files['layouts/' + id + '.json'] = JSON.stringify(a); }), data = async (id, d) => { const s = await S.seal('layout_' + id, d); hub(x => { x.files[backupPath(id)] = s; }); };
  put('todo', TODO); put('planner', USES); put('evil', EVIL); hub(x => { x.files['layouts/broken.json'] = '{'; x.files['layouts/README.md'] = 'x'; }); await data('todo', small); await data('planner', {}); await data('evil', {});
  const cli = (...a) => spawnSync(process.execPath, [dist('server.js'), '--home', home, ...a], { encoding: 'utf8', input: '' });
  c.ok('it does not start without its folder, repo or gh', spawnSync(process.execPath, [dist('server.js')]).status === 1 && /--platform/.test(cli().stderr) && /--gh/.test(cli('--platform', 'someone/apps').stderr)); c.ok('the key is asked for in a terminal only', /in a terminal/.test(cli('--set-key').stderr));
  c.ok('its folder is its user\'s alone', (fs.statSync(home).mode & 0o777) === 0o700);
  const require = createRequire(path.join(ROOT, '../exp7-composer-mcp/package.json')); void require;
  /* a client of its own: JSON-RPC lines over stdio */
  const { spawn } = await import('node:child_process'), srvp = spawn(process.execPath, [dist('server.js'), '--home', home, '--platform', 'someone/apps', '--gh', gh], { stdio: ['pipe', 'pipe', 'pipe'] }); let buf = '', n = 0, log = '', all = ''; const wait = new Map(); srvp.stderr.on('data', d => { log += d; });
  srvp.stdout.on('data', d => { buf += d; all += d; for (let i; (i = buf.indexOf('\n')) >= 0;) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } } });
  const rpc = (method, params) => new Promise((ok, no) => { const id = ++n; wait.set(id, ok); srvp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); setTimeout(() => no(new Error(method + ' had no answer: ' + log)), 90000).unref(); });
  const call = async (name, a) => { const r = (await rpc('tools/call', { name, arguments: a })).result, x = r.content[0].text; return r.isError ? { why: x } : JSON.parse(x); }, ask = (a, name, value) => call('ask_app', { app: a, name, ...(value === undefined ? {} : { value }) }), fresh = () => new Promise(ok => setTimeout(ok, 5100));
  try {
    await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } }); srvp.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    const tools = (await rpc('tools/list', {})).result.tools; c.ok('it has two tools, both read only', tools.length === 2 && tools.every(x => x.annotations.readOnlyHint === true) && tools.map(x => x.name).sort().join() === 'ask_app,list_apps');
    const l = await call('list_apps', {}), todo = l.apps.find(a => a.id === 'todo'); c.ok('the apps in the repo are listed, all off', l.apps.length === 3 && l.apps.every(a => a.on === false && !a.gives) && todo.name === 'Todo' && l.does_not_read.join() === 'broken', JSON.stringify(l));
    c.ok('one that is off is not asked', /switched off/.test((await ask('todo', 'list')).why)); cli('--on', 'todo');
    c.ok('with no key it says what to do', /--set-key/.test((await ask('todo', 'list')).why)); fs.writeFileSync(path.join(home, 'key.json'), JSON.stringify({ format: 'exp7-apps-mcp-key/1', code: S.code }), { mode: 0o600 }); c.ok('its status says that a key is set and not which', /key: set/.test(cli('--status').stdout) && !cli('--status').stdout.includes(S.code.slice(16, 40)));
    const a = await ask('todo', 'list'); c.ok('one that is on answers from its backup', JSON.stringify(a.answer) === JSON.stringify(small['todo.list']) && !!Date.parse(a.saved), JSON.stringify(a));
    const l2 = (await call('list_apps', {})).apps.find(x => x.id === 'todo'); c.ok('it is listed with all it gives, what is offered in a loop too', l2.on && ['add', 'list', 'one', 'two'].every(k => l2.gives.includes(k)) && !!Date.parse(l2.saved), JSON.stringify(l2)); c.ok('its day is this computer\'s', (await ask('todo', 'day')).answer === new Date().toDateString());
    c.ok('by its own code, its page and its circuit', (await ask('todo', 'shown')).answer === '1' && (await ask('todo', 'twice', 21.0)).answer?.value === 42, JSON.stringify([await ask('todo', 'shown'), await ask('todo', 'twice', 21)]));
    c.ok('what a page has is there', JSON.stringify((await ask('todo', 'box')).answer) === '[430,true,"q","é","hi","string"]', JSON.stringify(await ask('todo', 'box'))); c.ok('nothing is an answer too', (await ask('todo', 'nothing')).answer === null);
    for (const k of ['add', 'later']) { const r = await ask('todo', k, 'Paint'); c.ok('what would change it is not done: ' + k, /would change/.test(r.why || ''), JSON.stringify(r)); } c.ok('and leaves nothing behind', (await ask('todo', 'list')).answer.length === 1);
    c.ok('a name it does not give, and one that fails, say why', /offers no gone; it gives add, box/.test((await ask('todo', 'gone')).why) && /it takes a name/.test((await ask('todo', 'breaks')).why)); c.ok('an app that is not there', /no app nope/.test((await ask('nope', 'x')).why) && /push it again/.test((await ask('broken', 'x')).why));
    await data('todo', { 'todo.list': [{ id: 1, name: 'A' }, { id: 2, name: 'B' }] }); c.ok('a new backup is seen at the next question', (await ask('todo', 'list')).answer.length === 2);
    cli('--on', 'planner'); c.ok('one app works with another', (await ask('planner', 'from')).answer.length === 2 && (await ask('planner', 'lent')).answer.length === 2); c.ok('by kind too', JSON.stringify((await ask('planner', 'best')).answer) === '[[{"id":"todo","name":"Todo"}],{"by":"todo","n":3}]', JSON.stringify(await ask('planner', 'best'))); c.ok('and changes it no more than itself', /would change/.test((await ask('planner', 'tell')).why || ''), JSON.stringify(await ask('planner', 'tell')));
    cli('--off', 'todo'); await fresh(); c.ok('when the other one is off it is not reached', JSON.stringify((await ask('planner', 'best')).answer?.[0]) === '[]' || !!(await ask('planner', 'best')).why, JSON.stringify(await ask('planner', 'best'))); cli('--on', 'todo');
    cli('--on', 'evil'); const e = await ask('evil', 'tries'); c.ok('an app finds no way out of its context', !!e.answer && Object.entries(e.answer).every(([k, v]) => v === 'no' || /^(undefined)+$/.test(v)), JSON.stringify(e));
    const t0 = Date.now(), hang = await ask('todo', 'hangs'); c.ok('one that hangs is ended', /did not answer|stopped/.test(hang.why) && Date.now() - t0 < 15000, JSON.stringify(hang)); c.ok('and starts again', (await ask('todo', 'list')).answer.length === 2); c.ok('one that never answers', /did not answer/.test((await ask('todo', 'silent')).why));
    hub(x => { x.refuse = 401; }); await fresh(); c.ok('GitHub\'s no is said', /not signed in to GitHub/.test((await ask('todo', 'list')).why)); hub(x => { x.refuse = null; });
    c.ok('nothing was written to the repo', hub().asked.length > 0 && hub().asked.every(x => x.startsWith('GET '))); c.ok('the key is in no answer and no log', !(all + log).includes(S.code.split('.')[1]));
  } catch (err) { c.ok('the server answers', false, err.stack + '\n' + log); }
  srvp.stdin.end(); await new Promise(ok => { srvp.on('exit', ok); setTimeout(() => { srvp.kill(); ok(); }, 3000); });
  let left = ''; try { left = execFileSync('pgrep', ['-f', dist('box.cjs')], { encoding: 'utf8' }); } catch { /* none */ } c.ok('no app is left running when it ends', !left.trim(), left);
  fs.rmSync(tmp, { recursive: true, force: true }); return c;
}
