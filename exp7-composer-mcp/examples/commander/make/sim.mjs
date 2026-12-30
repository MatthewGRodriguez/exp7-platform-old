/* Computer players against each other, with the rules out of box11.html: node sim.mjs 300. Says how often each colour wins (even is right), and any error. */
import fs from 'node:fs';const g=fs.readFileSync(new URL('../box11.html',import.meta.url),'utf8'),src=g.slice(g.indexOf('const KIND ='),g.indexOf("/* ---- the game runs here"));const {Game,Bot,POOL,DEF,HEAD,rules,words}=new Function(src+';return {Game,Bot,POOL,DEF,HEAD,rules,words}')();
for(const c in POOL)console.log(c,POOL[c].length,new Set(POOL[c]).size,POOL[c].filter(n=>DEF[n].t==='creature').length);
globalThis.st=0;for(const n in DEF)for(const r of rules(DEF[n]))if(/undefined|NaN/.test(r))console.log('BAD',n,r);
const rng=s=>()=>(s=(s*48271)%2147483647)/2147483647;const win={},turns=[],why={};let errs=0,t0=Date.now();const N=+process.argv[2]||300;
for(let k=0;k<N;k++){const r=rng(k*7919+13),cs=['W','U','B','R','G'];for(let i=4;i>0;i--){const j=Math.floor(r()*(i+1));[cs[i],cs[j]]=[cs[j],cs[i]]}const G=Game(cs.slice(0,4),r);G.players.forEach((p,i)=>{G.ask[i]=Bot(G,i);G.draw(i,7)});
 G.step=async(w,t)=>{if(w==='stop')globalThis.st++; // invariants
  const ids=new Set();for(const p of G.players){for(const z of['lib','hand','field','grave','zone'])for(const c of p[z]){if(ids.has(c.id))throw new Error('twice '+c.d);ids.add(c.id)}if(!p.out){const n=G.players.flatMap(q=>[...q.lib,...q.hand,...q.field,...q.grave,...q.zone]).concat(G.stack.map(s=>s.c)).filter(c=>c.own===p.i&&!c.tk).length;if(n<98)throw new Error(p.name+' has '+n)}}};
 try{const w=await G.play();const c=w===null||w<0?'none':G.players[w].c;win[c]=(win[c]||0)+1;turns.push(G.turn);for(const p of G.players)if(p.out){const y=p.out.replace(/from .*/,'from a commander');why[y]=(why[y]||0)+1}}catch(e){errs++;if(errs<4)console.log(k,e.stack.split('\n').slice(0,4).join('\n'))}}
turns.sort((a,b)=>a-b);console.log({stopped:globalThis.st/N,win,errs,median:turns[N>>1],max:turns.at(-1),min:turns[0],why,ms:(Date.now()-t0)/N});
