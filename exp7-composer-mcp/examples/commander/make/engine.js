/* ---- the cards: names and pictures from Arcmage (credits below), what they cost and do is this game's own. name|generic.coloured|power/toughness, i(nstant), s(pell) or a(rtifact)|keywords|what it does (in: enters, die: dies, hit: hits a player, atk: attacks, up: your upkeep) ---- */
const KIND = { W: ['White', '#c9b675'], U: ['Blue', '#3f7fb5'], B: ['Black', '#6a5a80'], R: ['Red', '#c0482c'], G: ['Green', '#4a8a4c'] };
/*DATA*/
const DEF = {};
function parse(line, c) {
  const [n, cost, t, k, x] = line.split('|'), [g, p] = cost.split('.').map(Number), d = { n, c, g, p, mv: g + p, k: k ? k.split(',') : [], on: {}, ops: [], lord: 0, rock: 0 };
  if (t.includes('/')) { [d.pw, d.th] = t.split('/').map(Number); d.t = 'creature'; if (c === 'A') d.art = true; } else d.t = { i: 'instant', s: 'spell', a: 'artifact' }[t];
  for (const y of x ? x.split(';') : []) { const m = /^(in|die|hit|atk|up):(.*)$/.exec(y); if (m) d.on[m[1]] = m[2].split('+'); else if (/^lord/.test(y)) d.lord = +y.slice(4); else if (/^rock/.test(y)) d.rock = +y.slice(4); else d.ops = y.split('+'); }
  DEF[n] = d; return n;
}
const POOL = {}; for (const c in TEXT) POOL[c] = TEXT[c].split('\n').map(l => parse(l, c));
const HEAD = {}; for (const c in LEAD) HEAD[c] = parse(LEAD[c], c);
for (const c in KIND) for (const n of LAND[c]) DEF[n] = { n, c, g: 0, p: 0, mv: 0, k: [], on: {}, ops: [], t: 'land', lord: 0, rock: 0 };
/* words(op): what it does, said */
function words(o) {
  const m = /^([a-z]+)(\d*)(?::(\d+\/\d+):([^:]+)(?::(.+))?)?$/.exec(o), n = +m[2], s = n > 1 ? 's' : '';
  return { counter: 'stop a spell another player is casting', draw: 'draw ' + (n > 1 ? n + ' cards' : 'a card'), gain: 'gain ' + n + ' life', drain: 'each opponent loses ' + n + ' life and you gain ' + n, burn: 'deal ' + n + ' damage to each opponent', hurt: 'lose ' + n + ' life', dmg: 'deal ' + n + ' damage to any target', bolt: 'deal ' + n + ' damage to a creature', kill: 'destroy a creature an opponent controls', bounce: 'return an opponent’s creature to its owner’s hand', pump: 'a creature you control gets +' + n + '/+' + n + ' this turn', grow: 'put ' + n + ' +1/+1 counters on a creature you control', self: 'put ' + n + ' +1/+1 counter' + s + ' on it', team: 'your creatures get +' + n + '/+' + n + ' this turn', ramp: 'put ' + (n > 1 ? n + ' lands' : 'a land') + ' from your deck onto the table, tapped', raise: 'return the best creature card from your graveyard to your hand', wipe: 'destroy all creatures', sweep: 'deal ' + n + ' damage to each creature', tok: 'make ' + (n > 1 ? n : 'a') + ' ' + m[3] + ' ' + (s ? { Wolf: 'Wolves', Elf: 'Elves', Merfolk: 'Merfolk' }[m[4]] || m[4] + 's' : m[4]) + (m[5] ? ' with ' + m[5] : '') }[m[1]];
}
const cap = s => s[0].toUpperCase() + s.slice(1);
function rules(d) {
  const out = []; if (d.k.length) out.push(cap(d.k.join(', ')) + '.'); if (d.rock) out.push('Tap for ' + d.rock + ' mana.'); if (d.lord) out.push('Your other creatures get +' + d.lord + '/+' + d.lord + '.');
  for (const [k, w] of [['in', 'When it enters, '], ['atk', 'When it attacks, '], ['hit', 'When it hits a player, '], ['die', 'When it dies, '], ['up', 'In your upkeep, ']]) if (d.on[k]) out.push(w + d.on[k].map(words).join(', then ') + '.');
  if (d.ops.length) out.push(cap(d.ops.map(words).join(', then ')) + '.'); if (d.t === 'land') out.push('Tap for one ' + KIND[d.c][0].toLowerCase() + ' mana.'); return out;
}
const NEEDS = { dmg: 'any', bolt: 'creature', kill: 'theirs', bounce: 'theirs', pump: 'mine', grow: 'mine' }, verb = o => /^[a-z]+/.exec(o)[0], num = o => +(/^[a-z]+(\d+)/.exec(o) || [0, 0])[1];
/* ---- the game: four players, the rules, and who is asked. ask[i] answers for player i: main, attack, block, quick, target, discard ---- */
function Game(leads, rnd) {
  let next = 1; const G = { turn: 0, active: 0, phase: '', players: [], over: null, stack: [], humans: [], step: async () => {}, ask: [] };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const card = (d, own, tk) => ({ id: next++, d, own, ctl: own, tap: false, sick: true, hurt: 0, ctr: 0, up: 0, ...(tk ? { tk } : {}) }), def = c => c.tk || DEF[c.d];
  G.def = def; G.shuffle = shuffle; G.bump = n => { next = n; }; G.next = () => next;
  G.players = leads.map((c, i) => { const lead = { ...card(HEAD[c], i), cmd: true }; return { i, c, name: DEF[HEAD[c]].n.split(',')[0], life: 40, lib: shuffle([...POOL[c], ...POOL.A, ...Array.from({ length: 37 }, (_, k) => LAND[c][k % 5])].map(d => card(d, i))), hand: [], field: [], grave: [], zone: [lead], casts: 0, from: {}, out: '', landed: false }; });
  const P = G.players, alive = () => P.filter(p => !p.out), all = () => P.flatMap(p => p.field), has = (c, k) => def(c).k.includes(k); G.all = all; G.has = has; G.alive = alive;
  const isC = c => def(c).t === 'creature'; G.isC = isC; G.creatures = i => P[i].field.filter(isC); G.find = id => all().find(c => c.id === id);
  const lords = c => P[c.ctl].field.reduce((n, o) => n + (o !== c ? def(o).lord : 0), 0); G.pow = c => Math.max(0, def(c).pw + c.ctr + c.up + lords(c)); G.tou = c => def(c).th + c.ctr + c.up + lords(c); G.left = c => G.tou(c) - c.hurt;
  G.draw = (i, n) => { for (; n > 0; n--) { const c = P[i].lib.pop(); if (!c) { lose(i, 'has no cards left to draw'); return; } P[i].hand.push(c); } };
  G.mana = i => { const f = P[i].field.filter(c => !c.tap); return { lands: f.filter(c => def(c).t === 'land').length, rocks: f.reduce((n, c) => n + def(c).rock, 0) }; };
  G.cost = c => { const d = def(c); return { g: d.g + (c.cmd ? 2 * P[c.own].casts : 0), p: d.p }; };
  G.canPay = c => { const m = G.mana(c.own), k = G.cost(c); return m.lands >= k.p && m.lands + m.rocks >= k.p + k.g; };
  function pay(c) { const f = P[c.own].field.filter(x => !x.tap), k = G.cost(c); let g = k.g; const spare = f.filter(x => def(x).t === 'land').length - k.p; for (const r of f.filter(x => def(x).rock).sort((a, b) => def(b).rock - def(a).rock)) if (g > 0 && (def(r).rock <= g || spare < g)) { r.tap = true; g -= def(r).rock; } let n = k.p + Math.max(0, g); for (const l of f.filter(x => def(x).t === 'land')) if (n > 0) { l.tap = true; n--; } }
  G.legal = (op, i) => { if (verb(op) === 'counter') { const top = G.stack[G.stack.length - 1]; return { cards: [], players: [], spell: top && top.i !== i && !top.off ? top : null }; } const w = NEEDS[verb(op)]; if (!w) return null; const cs = all().filter(isC); return { cards: w === 'mine' ? cs.filter(c => c.ctl === i) : w === 'theirs' ? cs.filter(c => c.ctl !== i) : cs, players: w === 'any' ? alive().filter(p => p.i !== i).map(p => p.i) : [] }; };
  G.playable = (c, quick) => { const d = def(c), p = P[c.own]; if (d.t === 'land') return !quick && !p.landed; if (quick && d.t !== 'instant') return false; if (!G.canPay(c)) return false; return d.ops.every(o => { const l = G.legal(o, c.own); return !l || l.spell || l.cards.length + l.players.length > 0; }); };
  function out(c) { const f = P[c.ctl].field, i = f.indexOf(c); if (i >= 0) f.splice(i, 1); }
  const clean = c => { c.ctl = c.own; c.tap = false; c.sick = true; c.hurt = c.ctr = c.up = 0; delete c.dead; delete c.atk; delete c.on; };
  const home = (c, to) => { out(c); if (c.tk) return; clean(c); if (c.cmd) P[c.own].zone.push(c); else P[c.own][to].push(c); };
  function lose(i, why) { const p = P[i]; if (p.out) return; p.out = why; p.field = []; p.hand = []; for (const c of all()) if (c.atk === i) delete c.atk; const l = alive(); if (l.length === 1) G.over = l[0].i; else if (!l.length) G.over = -1; }
  G.gain = (i, n) => { P[i].life += n; }; G.hit = (i, n, src, fight) => { const p = P[i]; if (p.out || n <= 0) return; p.life -= n; if (src && fight && src.cmd) { p.from[src.id] = (p.from[src.id] || 0) + n; } if (src && has(src, 'lifelink')) G.gain(src.ctl, n); };
  const sting = (c, n, src) => { if (n <= 0) return; c.hurt += n; if (src && has(src, 'deathtouch')) c.dead = true; if (src && has(src, 'lifelink')) G.gain(src.ctl, n); };
  /* settle(): what has died goes, who has lost leaves, till nothing changes; then what dying brings */
  async function settle() {
    for (;;) {
      const gone = all().filter(c => isC(c) && (c.dead || G.left(c) <= 0)); for (const c of gone) { c.last = c.ctl; home(c, 'grave'); }
      for (const p of alive()) { const k = Object.keys(p.from).find(k => p.from[k] >= 21); if (p.life <= 0) lose(p.i, 'has no life left'); else if (k) lose(p.i, 'took 21 from ' + def(P.flatMap(q => [...q.zone, ...q.field, ...q.grave, ...q.hand, ...q.lib]).find(c => c.id === +k)).n); }
      if (!gone.length) return; if (gone.length < 4) await G.step('die', gone.map(c => def(c).n).join(', ') + (gone.length > 1 ? ' die.' : ' dies.'));
      for (const c of gone) if (def(c).on.die && !P[c.last].out && G.over === null) await run(def(c).on.die, c.last, c);
    }
  }
  async function run(ops, i, src, picked) {
    for (let k = 0; k < ops.length; k++) {
      if (P[i].out || G.over !== null) return; const o = ops[k], v = verb(o), n = num(o), l = G.legal(o, i); let t = picked ? picked[k] : null;
      if (l && v !== 'counter' && !picked) { if (!l.cards.length && !l.players.length) continue; t = await G.ask[i].target(o, l, src, false); if (!t) continue; }
      const tc = t && t.card !== undefined ? G.find(t.card) : null; if (l && v !== 'counter' && !(tc ? isC(tc) : t && t.player !== undefined && !P[t.player].out)) continue;
      if (v === 'counter') { if (t.spell) t.spell.off = true; } else if (v === 'draw') G.draw(i, n); else if (v === 'gain') G.gain(i, n); else if (v === 'hurt') P[i].life -= n; else if (v === 'burn') for (const p of alive()) { if (p.i !== i) G.hit(p.i, n); }
      else if (v === 'drain') { for (const p of alive()) if (p.i !== i) p.life -= n; G.gain(i, n); } else if (v === 'dmg' || v === 'bolt') { if (tc) sting(tc, n); else G.hit(t.player, n); }
      else if (v === 'kill') tc.dead = true; else if (v === 'bounce') home(tc, 'hand'); else if (v === 'pump') tc.up += n; else if (v === 'grow') tc.ctr += n; else if (v === 'self') { if (src && G.find(src.id)) src.ctr += n; } else if (v === 'team') for (const c of G.creatures(i)) c.up += n;
      else if (v === 'ramp') { for (let q = 0; q < n; q++) { const at = P[i].lib.findIndex(c => def(c).t === 'land'); if (at < 0) break; const [c] = P[i].lib.splice(at, 1); c.tap = true; P[i].field.push(c); } shuffle(P[i].lib); }
      else if (v === 'raise') { const g = P[i].grave.filter(isC).sort((a, b) => def(b).mv - def(a).mv)[0]; if (g) { P[i].grave.splice(P[i].grave.indexOf(g), 1); P[i].hand.push(g); } }
      else if (v === 'wipe') for (const c of all().filter(isC)) c.dead = true; else if (v === 'sweep') for (const c of all().filter(isC)) sting(c, n);
      else if (v === 'tok') { const m = /^tok(\d+):(\d+)\/(\d+):([^:]+)(?::(.+))?$/.exec(o); for (let q = 0; q < +m[1]; q++) P[i].field.push(card(null, i, { n: m[4], c: P[i].c, g: 0, p: 0, mv: 0, pw: +m[2], th: +m[3], t: 'creature', k: m[5] ? m[5].split(',') : [], on: {}, ops: [], lord: 0, rock: 0 })); }
      await settle();
    }
  }
  /* cast(i, id): from the hand or the command zone; false when it can't be, or when it was let go while choosing */
  G.cast = async (i, id, quick) => {
    const p = P[i], c = [...p.hand, ...p.zone].find(x => x.id === id); if (!c || !G.playable(c, quick)) return false; const d = def(c), from = p.zone.includes(c) ? p.zone : p.hand;
    if (d.t === 'land') { p.hand.splice(p.hand.indexOf(c), 1); p.field.push(c); p.landed = true; await G.step('land', p.name + ' plays ' + d.n + '.', c); return true; }
    const picked = []; for (const o of d.ops) { const l = G.legal(o, i); if (!l) { picked.push(null); continue; } if (verb(o) === 'counter') { picked.push({ spell: l.spell }); continue; } const t = await G.ask[i].target(o, l, c, true); if (!t) return false; picked.push(t); }
    pay(c); from.splice(from.indexOf(c), 1); if (c.cmd) p.casts++; const aim = picked.filter(Boolean).map(t => t.spell ? def(t.spell.c).n : t.card !== undefined ? def(G.find(t.card)).n : P[t.player].name).join(', '); const it = { c, i, picked, off: false }; G.stack.push(it); await G.step('cast', p.name + ' casts ' + d.n + (aim ? ' on ' + aim : '') + '.', c); await respond(it);
    G.stack.splice(G.stack.indexOf(it), 1); if (p.out || G.over !== null) return true; if (it.off) { if (c.cmd) p.zone.push(c); else p.grave.push(c); await G.step('stop', d.n + ' is stopped.', c); return true; }
    if (d.t === 'creature' || d.t === 'artifact') { p.field.push(c); if (d.on.in) await run(d.on.in, i, c); } else { p.grave.push(c); await run(d.ops, i, c, picked); } await settle(); return true;
  };
  /* respond(it): before a spell happens the others may answer it, in turn order, till nobody does; an answer can be answered too, and the last one happens first */
  async function respond(it) {
    for (let again = true, n = 0; again && n < 8 && !it.off && G.over === null; n++) { again = false; for (let k = 1; k < P.length; k++) { const q = P[(it.i + k) % P.length]; if (q.out || it.off || G.over !== null || !q.hand.some(c => G.playable(c, true))) continue; const a = await G.ask[q.i].respond(it); if (a && await G.cast(q.i, a, true)) { again = true; break; } } }
  }
  /* aims(it, i): whether a spell is at player i, or at something of theirs */
  G.aims = (it, i) => it.picked.some(t => t && (t.player === i || t.card !== undefined && (G.find(t.card) || {}).ctl === i)) || def(it.c).ops.concat(def(it.c).on.in || []).some(o => ['wipe', 'sweep', 'burn', 'drain'].includes(verb(o)));
  G.canAttack = c => isC(c) && !c.tap && (!c.sick || has(c, 'haste')); G.canBlock = (b, a) => isC(b) && !b.tap && (!has(a, 'flying') || has(b, 'flying') || has(b, 'reach'));
  async function main(i) { for (let n = 0; n < 60 && G.over === null && !P[i].out; n++) { const a = await G.ask[i].main(); if (!a) return; await G.cast(i, a, false); } }
  async function quick(i, when) { for (let n = 0; n < 10 && G.over === null && !P[i].out; n++) { if (!P[i].hand.some(c => G.playable(c, true))) return; const a = await G.ask[i].quick(when); if (!a) return; await G.cast(i, a, true); } }
  async function combat(i) {
    const can = G.creatures(i).filter(G.canAttack); if (!can.length) return; const picks = (await G.ask[i].attack()).filter(a => can.some(c => c.id === a.id) && P[a.to] && !P[a.to].out && a.to !== i); if (!picks.length) return;
    for (const a of picks) { const c = G.find(a.id); c.atk = a.to; if (!has(c, 'vigilance')) c.tap = true; } const by = {}; for (const a of picks) (by[a.to] = by[a.to] || []).push(def(G.find(a.id)).n);
    await G.step('attack', P[i].name + ' attacks ' + Object.keys(by).map(k => P[k].name + ' with ' + (by[k].length > 2 ? by[k].length + ' creatures' : by[k].join(' and '))).join(', and ') + '.');
    for (const a of picks) { const c = G.find(a.id); if (c && def(c).on.atk) await run(def(c).on.atk, i, c); } const on = () => all().filter(c => c.atk !== undefined && c.ctl === i), order = () => alive().filter(p => p.i !== i && on().some(c => c.atk === p.i));
    for (const p of order()) await quick(p.i, 'attacked');
    for (const p of order()) { const at = on().filter(c => c.atk === p.i); if (!at.length || !G.creatures(p.i).some(b => at.some(a => G.canBlock(b, a)))) continue; const seen = new Set(); let bs = (await G.ask[p.i].block(at)).filter(b => { const x = G.find(b.id), a = G.find(b.on); if (seen.has(b.id) || !x || x.ctl !== p.i || !a || a.atk !== p.i || !G.canBlock(x, a)) return false; seen.add(b.id); return true; });
      bs = bs.filter(b => !has(G.find(b.on), 'menace') || bs.filter(o => o.on === b.on).length > 1); for (const b of bs) G.find(b.id).on = b.on; if (bs.length) await G.step('block', P[p.i].name + ' blocks with ' + bs.map(b => def(G.find(b.id)).n).join(', ') + '.'); }
    const blocked = new Set(all().filter(c => c.on).map(c => c.on)); await quick(i, 'blocked'); for (const p of order()) await quick(p.i, 'blocked');
    const first = c => has(c, 'first strike'), quickly = on().some(first) || all().some(c => c.on && first(c));
    for (const now of quickly ? [true, false] : [false]) {
      const hits = []; for (const a of on()) { const bs = all().filter(b => b.on === a.id); if (first(a) === now) { let n = G.pow(a); if (!blocked.has(a.id)) hits.push([a, null, n]); else { bs.forEach((b, k) => { const need = has(a, 'deathtouch') ? Math.min(1, n) : Math.max(0, G.left(b)), last = k === bs.length - 1 && !has(a, 'trample'), x = last ? n : Math.min(n, need); if (x > 0) hits.push([a, b, x]); n -= x; }); if (has(a, 'trample') && n > 0) hits.push([a, null, n]); } } for (const b of bs) if (first(b) === now) hits.push([b, a, G.pow(b)]); }
      const struck = []; for (const [s, t, n] of hits) { if (t) sting(t, n, s); else if (n > 0 && !P[s.atk].out) { G.hit(s.atk, n, s, true); struck.push(s); } } if (hits.length) await G.step('damage', ''); await settle(); for (const s of struck) if (def(s).on.hit && G.find(s.id) && G.over === null) await run(def(s).on.hit, s.ctl, s); if (G.over !== null) return;
    }
  }
  const phase = async (i, name) => { G.phase = name; await G.step('phase', ''); };
  G.rest = async (i, from) => {
    const p = P[i]; if (from !== 'second') { await phase(i, 'main'); await main(i); if (G.over !== null) return; await phase(i, 'combat'); await combat(i); for (const c of all()) { delete c.atk; delete c.on; } if (G.over !== null) return; }
    if (!p.out) { await phase(i, 'second'); await main(i); } if (G.over !== null) return; await phase(i, 'end'); while (!p.out && p.hand.length > 7) { const id = await G.ask[i].discard(), k = Math.max(0, p.hand.findIndex(c => c.id === id)); p.grave.push(...p.hand.splice(k, 1)); } for (const c of all()) { c.hurt = 0; c.up = 0; } await settle();
  };
  G.begin = async i => { const p = P[i]; G.active = i; if (i === G.first) G.turn++; p.landed = false; for (const c of p.field) { c.tap = false; c.sick = false; } await phase(i, 'start'); for (const c of [...p.field]) if (def(c).on.up && G.find(c.id) && G.over === null) await run(def(c).on.up, i, c); if (G.over === null && !p.out) { G.draw(i, 1); await settle(); } };
  G.play = async resume => { let i = resume ? G.active : G.first; if (resume) { await G.rest(i); i = (i + 1) % P.length; } while (G.over === null && G.turn < 200) { if (!P[i].out) { await G.begin(i); if (G.over === null && !P[i].out) { if (G.humans.includes(i) && G.keep) G.keep(); await G.rest(i); } } i = (i + 1) % P.length; } return G.over; };
  G.first = 0; return G;
}
/* ---- the computer's play ---- */
function Bot(G, i) {
  const P = G.players, me = P[i], def = G.def, worth = c => G.pow(c) + G.left(c) * 0.5 + def(c).k.length * 1.2 + (c.cmd ? 3 : 0) + def(c).lord * 3 + (def(c).on.up || def(c).on.atk ? 2 : 0);
  const best = cs => cs.slice().sort((a, b) => worth(b) - worth(a))[0], foes = () => G.alive().filter(p => p.i !== i), threat = p => G.creatures(p.i).reduce((n, c) => n + G.pow(c), 0);
  function pick(o, l) {
    const v = verb(o), n = num(o); if (v === 'dmg' || v === 'bolt') { const dead = l.players.find(k => P[k].life <= n); if (dead !== undefined) return { player: dead }; const c = best(l.cards.filter(c => c.ctl !== i && G.left(c) <= n)); if (c && (worth(c) >= 3 || !l.players.length)) return { card: c.id }; if (l.players.length) return { player: l.players.slice().sort((a, b) => P[a].life - P[b].life)[0] }; return null; }
    const c = best(l.cards); return c ? { card: c.id } : null;
  }
  const useful = c => { const d = def(c); return d.ops.every(o => { const v = verb(o), l = G.legal(o, i); if (v === 'pump' || v === 'counter') return false; if (v === 'team') return G.phase === 'main' && G.creatures(i).filter(G.canAttack).length > 2; if (v === 'wipe' || v === 'sweep') { const mine = G.creatures(i).reduce((n, c) => n + worth(c), 0); return foes().reduce((n, p) => n + G.creatures(p.i).reduce((m, c) => m + worth(c), 0), 0) > mine * 2.2 + 12; } if (v === 'raise') return me.grave.some(G.isC); if (v === 'kill' || v === 'bounce') { const b = best(l.cards); return b && worth(b) >= 4.5; } if (v === 'bolt') { const t = pick(o, l); return t && worth(G.find(t.card)) >= 3; } return true; }); };
  /* fight(a, b): how it goes for a, struck by b: does each die */
  const fight = (a, b) => { const f = G.has(a, 'first strike') && !G.has(b, 'first strike'), s = G.has(b, 'first strike') && !G.has(a, 'first strike'), killB = G.pow(a) >= G.left(b) || G.pow(a) > 0 && G.has(a, 'deathtouch'), killA = G.pow(b) >= G.left(a) || G.pow(b) > 0 && G.has(b, 'deathtouch'); return { a: killA && !(f && killB), b: killB && !(s && killA) }; };
  return {
    main: async () => {
      const land = me.hand.find(c => def(c).t === 'land'); if (land && !me.landed) return land.id; const cs = [...me.hand, ...me.zone].filter(c => def(c).t !== 'land' && G.playable(c) && useful(c)); if (!cs.length) return null;
      const score = c => def(c).mv + (c.cmd ? 3 : 0) + (G.turn < 6 && (def(c).rock || Object.values(def(c).on).flat().concat(def(c).ops).some(o => verb(o) === 'ramp')) ? 4 : 0) + (def(c).ops.some(o => verb(o) === 'kill') ? 2 : 0); return cs.sort((a, b) => score(b) - score(a))[0].id;
    },
    /* they go for whoever threatens them most, and for the next player round the table before the others, so that they don't all fall on the weakest */
    attack: async () => {
      const can = G.creatures(i).filter(c => G.canAttack(c) && G.pow(c) > 0), out = []; let guard = foes().reduce((n, p) => Math.max(n, threat(p)), 0) >= me.life * 0.6 ? Math.ceil(can.length / 2) : 0; const used = {};
      const goal = foes().map(p => ({ p, wall: G.creatures(p.i).filter(b => !b.tap), s: p.life * 0.4 + (p.i - i + 4) % 4 * 9 - threat(p) * 1.2 + G.creatures(p.i).filter(b => !b.tap).length * 3 })).sort((a, b) => a.s - b.s);
      for (const c of can.sort((a, b) => G.pow(b) - G.pow(a))) { for (const g of goal) { const bs = g.wall.filter(b => G.canBlock(b, c)), kill = can.reduce((n, x) => n + G.pow(x), 0) >= g.p.life + g.wall.length * 3, bad = bs.filter(b => fight(c, b).a && (!fight(c, b).b || worth(b) < worth(c) - 1)).length; if (kill || !bs.length || bad <= (used[g.p.i] || 0) * 0.5 && bad < 2 && (bad === 0 || G.has(c, 'menace'))) { if (guard > 0 && !G.has(c, 'vigilance') && !kill) { guard--; break; } out.push({ id: c.id, to: g.p.i }); used[g.p.i] = (used[g.p.i] || 0) + 1; break; } } } return out;
    },
    block: async at => {
      const free = G.creatures(i).filter(b => !b.tap), out = []; let coming = at.reduce((n, a) => n + G.pow(a), 0); const lead = at.some(a => a.cmd && (me.from[a.id] || 0) + G.pow(a) >= 21), desperate = () => coming >= me.life || lead;
      for (const a of at.slice().sort((x, y) => G.pow(y) - G.pow(x))) { const bs = free.filter(b => G.canBlock(b, a)); if (!bs.length) continue; if (G.has(a, 'menace')) { if (bs.length > 1 && desperate()) for (const b of bs.sort((x, y) => worth(x) - worth(y)).slice(0, 2)) { out.push({ id: b.id, on: a.id }); free.splice(free.indexOf(b), 1); } continue; }
        const rate = b => { const f = fight(a, b); return f.a && !f.b ? 10 : !f.b ? 6 : f.a ? 3 + worth(a) - worth(b) : -5 - worth(b); }, b = bs.sort((x, y) => rate(y) - rate(x))[0]; if (rate(b) > 2.5 || desperate()) { out.push({ id: b.id, on: a.id }); free.splice(free.indexOf(b), 1); coming -= G.pow(a); } } return out;
    },
    quick: async when => { if (when !== 'blocked') return null; for (const c of me.hand.filter(c => G.playable(c, true))) { const o = def(c).ops[0]; if (verb(o) !== 'pump') continue; const n = num(o); for (const x of G.creatures(i)) { const foe = x.on ? G.find(x.on) : G.all().find(b => b.on === x.id); if (!foe) continue; const f = fight(x, foe), g = { a: G.pow(foe) >= G.left(x) + n || G.has(foe, 'deathtouch'), b: G.pow(x) + n >= G.left(foe) }; if (f.a && !g.a || !f.b && g.b && !g.a) { aim = x.id; return c.id; } } } return null; },
    respond: async it => {
      const mine = me.hand.filter(c => G.playable(c, true)); if (it.i === i) return null; const d = def(it.c), stop = mine.filter(c => def(c).ops.some(o => verb(o) === 'counter')).sort((a, b) => def(a).mv - def(b).mv)[0];
      if (stop && (it.c.cmd || d.mv >= 5 || d.mv >= 3 && G.aims(it, i))) return stop.id;
      for (const [k, o] of d.ops.entries()) { const t = it.picked[k], c = t && t.card !== undefined ? G.find(t.card) : null; if (!c || c.ctl !== i || verb(o) !== 'bolt' && verb(o) !== 'dmg' || G.left(c) > num(o)) continue; const save = mine.find(x => verb(def(x).ops[0]) === 'pump' && G.left(c) + num(def(x).ops[0]) > num(o)); if (save) { aim = c.id; return save.id; } } return null;
    },
    target: async (o, l) => { if (verb(o) === 'pump' && aim && l.cards.some(c => c.id === aim)) { const t = aim; aim = 0; return { card: t }; } return pick(o, l); },
    discard: async () => me.hand.slice().sort((a, b) => def(b).mv - def(a).mv)[0].id
  };
}
let aim = 0;
