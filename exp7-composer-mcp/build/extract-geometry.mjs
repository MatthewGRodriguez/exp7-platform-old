/* extract-geometry: the composer's own box and artboard functions, taken out of the lean's composer block (Exp7Composer) word
 * for word, so the MCP app moves, scales and checks boxes exactly as the composer does. Nothing is rewritten: the block is parsed,
 * the wanted functions and every top-level name they reach are kept in the block's order, and the rest is left behind. A var
 * declared beside others (var a = 1, b = 2) is written as its own var statement; its text is otherwise as the block has it.
 *   node build/extract-geometry.mjs [lean.html] [out.js]
 * Defaults: ../exp7-platform/exp7-platform-lean.html in this repo, dist/composer-geometry.js here.
 * Strict fail: a wanted name the block lacks, or a kept piece that reaches the page (root, window, document, another Exp7
 * module), stops the build and names it. The output is a plain script that sets globalThis.Exp7ComposerGeometry; its header
 * names the lean's sha256 and the composer's VERSION, so a stale copy is seen. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LEAN = path.resolve(process.argv[2] || path.join(HERE, '../../exp7-platform/exp7-platform-lean.html'));
const OUT = path.resolve(process.argv[3] || path.join(HERE, '../dist/composer-geometry.js'));

/* the names the MCP app uses: constants, checks and the gizmo's moves (groups come with step 5) */
export const WANT = ['ID', 'VERSION', 'MAX', 'NAME', 'BRIEF', 'IDS', 'BOARD', 'BOX', 'HANDLE', 'TURN_ZONE', 'SNAP',
  'boardWhy', 'boardRect', 'boardSays', 'boxWhy', 'depthWhy', 'apart', 'clash', 'extent', 'reach', 'newBox', 'snap',
  'frameOf', 'toView', 'hitBox', 'moveBox', 'scaleBox', 'turnBox', 'corners'];
/* names a kept piece may use without having them: the language's own */
const GLOBALS = new Set(['Math', 'Object', 'Array', 'Number', 'String', 'JSON', 'isFinite', 'isNaN', 'undefined', 'NaN', 'Infinity', 'arguments', 'RegExp']);

export function extract(leanText) {
  const m = /<script data-exp7-shared="composer">([\s\S]*?)<\/script>/.exec(leanText);
  if (!m) throw new Error('the lean has no composer block (data-exp7-shared="composer")');
  const src = m[1], ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: 'script' });
  /* the block is one IIFE: (function (root) { ... })(...) */
  const st = ast.body.find(s => s.type === 'ExpressionStatement' && s.expression.type === 'CallExpression' && /Function/.test(s.expression.callee.type));
  if (!st) throw new Error('the composer block is not one (function (root) { ... })(...)');
  const body = st.expression.callee.body.body;
  /* top-level pieces: each function declaration, each var declarator */
  const pieces = [];
  body.forEach(s => {
    if (s.type === 'FunctionDeclaration') pieces.push({ name: s.id.name, node: s, source: src.slice(s.start, s.end), text: src.slice(s.start, s.end) });
    else if (s.type === 'VariableDeclaration') s.declarations.forEach(d => { if (d.id.type === 'Identifier') pieces.push({ name: d.id.name, node: d, source: src.slice(d.start, d.end), text: s.kind + ' ' + src.slice(d.start, d.end) + ';' }); });
  });
  const byName = new Map(pieces.map(p => [p.name, p]));
  const missing = WANT.filter(n => !byName.has(n));
  if (missing.length) throw new Error('the composer block has no ' + missing.join(', '));
  /* what each piece reads: identifiers that are not a member's property or an object key (acorn-walk skips those) */
  /* names a piece declares inside itself (parameters, vars, inner functions) shadow the top-level ones of the same name; the
   * free-name check below catches a real top-level read this hides */
  const declared = node => { const s = new Set(); walk.full(node, n => {
    if ((n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression') && n !== node) { if (n.id) s.add(n.id.name); }
    if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression') n.params.forEach(q => q.type === 'Identifier' && s.add(q.name));
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n !== node) s.add(n.id.name);
  }); return s; };
  const reads = p => { const own = declared(p.node), s = new Set(); walk.full(p.node, n => { if (n.type === 'Identifier' && !own.has(n.name)) s.add(n.name); }); return s; };
  const keep = new Set(), todo = WANT.slice();
  while (todo.length) {
    const n = todo.pop(); if (keep.has(n)) continue; keep.add(n);
    for (const r of reads(byName.get(n))) if (byName.has(r) && !keep.has(r)) todo.push(r);
  }
  /* a kept piece must not reach the page or another module */
  const bad = [];
  for (const n of keep) for (const r of reads(byName.get(n))) if (/^(root|window|document|globalThis|self)$/.test(r) || /^Exp7|^JR/.test(r)) bad.push(n + ' reads ' + r);
  if (bad.length) throw new Error('kept pieces reach outside the composer: ' + bad.join('; '));
  const kept = pieces.filter(p => keep.has(p.name));
  /* every free name of the kept text is kept, a parameter or local, or the language's own */
  const code = kept.map(p => p.text).join('\n');
  const local = new Set(); walk.full(acorn.parse(code, { ecmaVersion: 2022 }), n => {
    if (n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression') { if (n.id) local.add(n.id.name); n.params.forEach(q => q.type === 'Identifier' && local.add(q.name)); }
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier') local.add(n.id.name);
  });
  const free = new Set(); walk.full(acorn.parse(code, { ecmaVersion: 2022 }), n => { if (n.type === 'Identifier' && !local.has(n.name) && !GLOBALS.has(n.name)) free.add(n.name); });
  if (free.size) throw new Error('kept pieces read names they do not have: ' + [...free].join(', '));
  const version = /var ID = 'composer', VERSION = (\d+)/.exec(src);
  if (!version) throw new Error('the composer block names no VERSION');
  return { code, kept: kept.map(p => p.name), pieces: kept.map(p => ({ name: p.name, source: p.source })), version: Number(version[1]) };
}

export function script(leanText) {
  const x = extract(leanText), sha = createHash('sha256').update(leanText).digest('hex');
  return '/* Exp7ComposerGeometry: the composer\'s own box and artboard functions, copied word for word from the lean\'s composer\n' +
    ' * block by exp7-composer-mcp/build/extract-geometry.mjs. Do not edit: build again.\n' +
    ' * lean sha256 ' + sha + ', composer ' + x.version + ', ' + x.kept.length + ' pieces. */\n' +
    '(function (root) {\n  "use strict";\n' + x.code + '\n' +
    '  root.Exp7ComposerGeometry = Object.freeze({ LEAN_SHA256: ' + JSON.stringify(sha) + ', ' + WANT.map(n => n + ': ' + n).join(', ') + ' });\n' +
    '})(globalThis);\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = script(fs.readFileSync(LEAN, 'utf8'));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, out);
  console.log('wrote ' + path.relative(process.cwd(), OUT) + ' (' + out.length + ' bytes) from ' + path.relative(process.cwd(), LEAN));
}
