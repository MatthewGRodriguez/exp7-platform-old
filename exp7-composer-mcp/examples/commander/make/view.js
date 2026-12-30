/* what the rules send is shown, and what is pressed goes back to them: { w: whose side, n: the question it was an answer to, a: what, v: on what } */
const RULES = '%rules%', el = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'); let S = null;
const size = (h, w) => { document.documentElement.style.fontSize = (10 * Math.min(innerHeight / h, innerWidth / (w || 1200) / (S.sides ? S.sides.length : 1))).toFixed(3) + 'px'; }, seen = () => S && innerWidth > 0 && innerHeight > 0;
const p = (a, v) => ' data-a="' + a + '"' + (v === undefined ? '' : ' data-v="' + v + '"'), sides = f => { el('v').innerHTML = S.sides.map((s, i) => '<div class="side" data-w="' + i + '">' + f(s, i) + '</div>').join(''); };
exp7.on('show', v => { S = v; if (seen()) paint(); }); addEventListener('resize', () => { if (seen()) paint(); });
(function hello(n) { if (S) return; exp7.send(RULES, 'ready'); if (n < 60) setTimeout(hello, 250, n + 1); })(0);
document.addEventListener('click', e => { const b = e.target.closest('.p'); if (!b || !S) return; const w = +((b.closest('.side') || { dataset: {} }).dataset.w || 0), a = b.dataset.a; if (a === 'score') exp7.page('page1'); exp7.send(RULES, 'press', { w, n: S.sides && S.sides[w] ? S.sides[w].n : 0, a, v: b.dataset.v }); });
