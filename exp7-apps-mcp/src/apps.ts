/* The person's apps, as an agent on this computer may ask them: those in the app repo that are switched on here, each with its data out of its sealed backup.
 * An agent asks for what an app offers (exp7.offer), and the app's own code answers, as it answers another app. Nothing is changed: what is asked runs on a copy, and when
 * the app would have changed its data the answer is that it was not done, and the copy is thrown away. */
import type { App, Desk, Json, Lean } from './lean.js';
import type { Home } from './home.js';
import type { Repo } from './repo.js';
import { backupPath, openBackup } from './backup.js';
import { Running } from './run.js';
import { toolName, type About, type Schema } from './about.js';

/* bound driven: what the repo said holds for 5 seconds; an app that is not asked for 5 minutes is ended; one question has 60 seconds in all */
const FRESH = 5000, IDLE = 300000, WHOLE = 60000, SHA = /^[0-9a-f]{40}$/;
/* one thing an app gives, with what the app says of it; why_not: its description was not whole */
export interface Given { name: string; says?: string; takes?: Schema; changes?: true; why_not?: string }
export interface Tool { tool: string; app: string; title: string; name: string; about: About }
export interface Listed { id: string; name: string; on: boolean; gives?: Given[]; works_with?: string[]; saved?: string; why?: string }
export type Answer = { ok: true; answer: Json; saved: string; device: string } | { ok: false; why: string };
interface Known { app: App; sha: string; gives: string[] }
interface Up { run: Running; mark: string; saved: string; device: string; beside: Up[]; timer?: NodeJS.Timeout }

export class Apps {
  private files = new Map<string, { sha: string; app: App | null }>(); private at = 0; private known = new Map<string, Known>(); private left: string[] = [];
  private up = new Map<string, Up>(); private last = new Map<string, Tool[]>(); private turn: Promise<unknown> = Promise.resolve();
  constructor(private lean: Lean, private repo: Repo, private home: Home) {}

  /* read() -> the apps in the repo as they are now; a file is read again only when it changed */
  private async read(): Promise<string | null> {
    if (Date.now() - this.at < FRESH) return null; const l = await this.repo.list(this.lean.folder); if (!l.ok) return 'your app repo could not be read: ' + l.why;
    const known = new Map<string, Known>(), left: string[] = [];
    for (const e of l.files) {
      const id = e.name.replace(/\.json$/, ''); if (e.type !== 'file' || !e.name.endsWith('.json') || !this.lean.isId(id) || !SHA.test(e.sha)) continue;
      let had = this.files.get(id); if (!had || had.sha !== e.sha) { const t = await this.repo.text(this.lean.folder + '/' + e.name); if (!t.ok) return 'the app ' + id + ' could not be read: ' + t.why; had = { sha: e.sha, app: this.lean.app(id, t.text) }; this.files.set(id, had); }
      if (had.app) known.set(id, { app: had.app, sha: had.sha, gives: [...new Set(this.lean.gives(had.app))] }); else left.push(id);
    }
    this.known = known; this.left = left; this.at = Date.now(); return null;
  }
  async list(): Promise<{ ok: true; apps: Listed[]; left: string[] } | { ok: false; why: string }> {
    const w = await this.read(); if (w) return { ok: false, why: w }; const on = new Set(this.home.on()), more = new Map<string, Partial<Listed>>();
    /* one that is on is run, since only then is it known all it gives, and whether its backup opens */
    for (const id of this.known.keys()) if (on.has(id)) more.set(id, await this.next(async () => { const u = await this.running(id); await u.run.up; if (u.run.dead !== null) throw new Error('it stopped: ' + u.run.dead); return { gives: this.given(u.run), saved: u.saved }; }).catch((e: Error) => ({ why: e.message })));
    return { ok: true, left: this.left, apps: [...this.known.values()].map(k => ({ id: k.app.id, name: k.app.name, on: on.has(k.app.id), ...more.get(k.app.id), ...(k.app.uses.length || k.app.kinds.length ? { works_with: [...k.app.uses, ...k.app.kinds.map(x => 'any app that gives ' + x)] } : {}) })) };
  }
  /* ask(id, name, value): one question at a time, in the order asked */
  ask(id: string, name: string, value: Json): Promise<Answer> { return this.next(() => this.now(id, name, value)).catch((e: Error): Answer => ({ ok: false, why: e.message })); }
  private given(r: Running): Given[] { return [...r.offers].sort().map(name => { const a = r.about.get(name); return !a ? { name } : 'why' in a ? { name, why_not: a.why } : { name, says: a.says, ...(a.takes ? { takes: a.takes } : {}), ...(a.changes ? { changes: true as const } : {}) }; }); }
  /* tools() -> a tool of its own for each thing described, of the apps that are on, as each last said when it ran; what changes an app has none, since this only reads. Two of one name: the first keeps it */
  tools(): Tool[] {
    const l = new Map<string, Tool>();
    for (const [id, u] of this.up) if (u.run.dead === null) this.last.set(id, [...u.run.offers].sort().flatMap(name => { const about = u.run.about.get(name), tool = toolName(id, name); return about && !('why' in about) && !about.changes && tool ? [{ tool, app: id, title: u.run.app.name, name, about }] : []; }));
    for (const id of this.home.on()) if (this.known.has(id)) for (const t of this.last.get(id) || []) if (!l.has(t.tool) && l.size < 100) l.set(t.tool, t);
    return [...l.values()];
  }
  private next<T>(f: () => Promise<T>): Promise<T> { const r = this.turn.then(f); this.turn = r.catch(() => null); return r; }

  private async now(id: string, name: string, value: Json): Promise<Answer> {
    const w = await this.read(); if (w) return { ok: false, why: w }; const k = this.known.get(id);
    if (!k) return { ok: false, why: 'there is no app ' + id + ' in ' + this.repo.name + (this.left.includes(id) ? ' that reads: push it again' : '') };
    if (!this.home.on().includes(id)) return { ok: false, why: k.app.name + ' is switched off for agents. Its owner switches it on, on this computer, with --on ' + id };
    const u = await this.running(id); await u.run.up; const runs = [u, ...u.beside].map(x => x.run), before = runs.map(r => r.changes); let timer: NodeJS.Timeout | undefined;
    const a = await Promise.race([u.run.host.desk.ask('agent', name, value), new Promise<Json>(ok => { timer = setTimeout(() => ok({ why: 'it did not answer' }), WHOLE); })]); clearTimeout(timer);
    const all = [u, ...u.beside], dead = u.run.dead; const why = a && typeof a === 'object' && Object.keys(a).length === 1 && typeof (a as { why?: unknown }).why === 'string' ? (a as { why: string }).why : null;
    if (dead !== null) { this.stop(id); return { ok: false, why: k.app.name + ' stopped: ' + dead }; }
    if (all.some((x, i) => x.run.changes !== (before[i] ?? x.run.changes))) { this.stop(id); return { ok: false, why: 'that would change ' + k.app.name + ', and this only reads. Nothing was changed' }; }
    if (why === 'it did not answer') this.stop(id); if (why !== null) return { ok: false, why: why.startsWith('it offers no ') ? why + '; it gives ' + ([...u.run.offers].sort().join(', ') || 'nothing') : why };
    return { ok: true, answer: JSON.parse(JSON.stringify(a ?? null)) as Json, saved: u.saved, device: u.device };
  }

  /* state(id): what an app and its data are now, by the repo; and the day, since an app that ran yesterday can still think it is */
  private async state(id: string): Promise<{ mark: string; path: string | null }> {
    const p = backupPath(id), l = await this.repo.list(p.slice(0, p.lastIndexOf('/'))); if (!l.ok) throw new Error('the backup of ' + id + ' could not be read: ' + l.why);
    const f = l.files.find(e => e.path === p); return { mark: this.known.get(id)!.sha + ' ' + (f ? f.sha : 'none') + ' ' + new Date().toDateString(), path: f ? p : null };
  }
  /* running(id): the app, running with its data as last backed up, and those it works with beside it as it asks for them; one that is out of date starts over */
  private async running(id: string): Promise<Up> {
    const s = await this.state(id); let u = this.up.get(id);
    if (u && (u.run.dead !== null || u.mark !== s.mark || (await Promise.all(u.beside.map(async b => b.run.dead !== null || !this.known.has(b.run.app.id) || (await this.state(b.run.app.id)).mark !== b.mark))).some(Boolean))) { this.stop(id); u = undefined; }
    if (!u) { u = await this.start(id, s, true); this.up.set(id, u); }
    clearTimeout(u.timer); u.timer = setTimeout(() => this.stop(id), IDLE); u.timer.unref(); return u;
  }
  private async start(id: string, s: { mark: string; path: string | null }, first: boolean): Promise<Up> {
    const k = this.known.get(id)!, key = this.home.key(); let b = { savedAt: '', device: '', data: {} as Record<string, unknown> };
    if (s.path) { if (!key) throw new Error('there is no key here for your apps\' backups. Its owner types the key code in a terminal on this computer, with --set-key'); const t = await this.repo.text(s.path); if (!t.ok) throw new Error('the backup of ' + k.app.name + ' could not be read: ' + t.why); try { b = await openBackup(this.lean, id, t.text, key); } catch (e) { throw new Error(k.app.name + ': ' + (e as Error).message); } }
    else if (first) throw new Error(k.app.name + ' has no backup in ' + this.repo.name + ' yet: open it in Exp7 once, signed in');
    const beside = new Map<string, Promise<Up>>(), up: Up = { run: null as unknown as Running, mark: s.mark, saved: b.savedAt, device: b.device, beside: [] };
    const none = { why: 'an app beside another one reaches no third' }, of = (kind: string) => { const on = this.home.on(); return [...this.known.values()].filter(x => x.app.id !== id && on.includes(x.app.id) && x.gives.includes(kind)).map(x => ({ id: x.app.id, name: x.app.name })); };
    up.run = new Running(this.lean, k.app, b.data, {
      kind: kind => !first ? none : k.app.kinds.includes(kind) ? of(kind) : { why: 'this app does not list ' + kind + ' among the kinds of app it uses' },
      other: async (o, kind): Promise<{ desk: Desk } | { why: string }> => {
        if (!first) return none; if (!this.known.has(o)) return { why: 'there is no app ' + o + ' here' }; if (!this.home.on().includes(o)) return { why: o + ' is switched off for agents' };
        if (kind === undefined ? !k.app.uses.includes(o) : !k.app.kinds.includes(kind) || !of(kind).some(x => x.id === o)) return { why: 'this app does not list ' + o + ' among the apps it uses' };
        if (!beside.has(o)) { if (beside.size >= 4) return { why: 'four other apps at a time' }; beside.set(o, this.state(o).then(st => this.start(o, st, false)).then(x => { up.beside.push(x); if (up.run.dead !== null) x.run.end(); return x; })); }
        try { return { desk: (await beside.get(o)!).run.host.desk }; } catch (e) { return { why: (e as Error).message }; }
      }
    });
    return up;
  }
  private stop(id: string) { const u = this.up.get(id); if (!u) return; this.up.delete(id); clearTimeout(u.timer); [u, ...u.beside].forEach(x => x.run.end()); }
  end() { [...this.up.keys()].forEach(id => this.stop(id)); }
}
