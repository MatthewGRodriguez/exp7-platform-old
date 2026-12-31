/* Pushing an app: a finished layout, put in the person's own app repo, where the platform reads it (layouts/<id>.json; its Exp7LayoutApps).
 * Matthew 2026-12-29: "it needs to be a composer feature to be able to actually push an app to the users app repo for the platform".
 * GitHub's own program, gh, does it with the sign-in this computer has already. The composer never sees, asks for or keeps a key. It reaches the
 * one repo it was started with (--platform owner/name), and in it writes one file a push, by the layout's id. What is written is what
 * finish_layout makes: no brief, reference image or shared data. Nothing is taken away or written anywhere else.
 * Opening one (Matthew 2026-12-31: "opening platform apps into your composer, that means apps shared to you too") is the other way: the apps in that repo, and those another person
 * shares with this one, which are read from that person's repo, and only read. */
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { APP_FORMAT, MAX_APP, type Failed, type Layouts, type Opened, type Read, type Result } from './layouts.js';

export const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
export interface Pushed { repo: string; file: string; name: string; was: 'new' | 'updated' | 'same'; public: boolean; boxes: string[]; left: string[]; older: string[]; uses: string[]; kinds: string[] }
/* one app that can be opened. how: own; copy, their own copy of one by another person; together, one app with another person, whose file it is. people: who else has this own app together with them */
export interface Theirs extends Opened { id: string; name: string; people?: string[] }
interface Found extends Theirs { repo: string; sha: string }
/* bound driven: one call to GitHub has 30 seconds, and an answer at most 12 MiB (an app's file is at most 8) */
const WAIT = 30000, MAX = 12582912;
const APP = /^[A-Za-z][A-Za-z0-9_]{0,59}\.json$/;
export interface Open { read: Read; left: Failed[]; was: 'here' | 'new' }
const no = (why: string): { ok: false; why: string } => ({ ok: false, why });

export class Platform {
  private busy: Promise<unknown> = Promise.resolve();
  constructor(readonly repo: string, private gh: string) {
    if (!REPO.test(repo)) throw new Error('--platform is the app repo, as owner/name');
    if (!fs.statSync(gh, { throwIfNoEntry: false })?.isFile()) throw new Error('--gh is where GitHub\'s program gh is: ' + gh + ' is not a file');
  }

  /* api(path, jq, body) -> what GitHub said, or the status it refused with (0: it was not reached) */
  private api(path: string, jq: string | null, body?: unknown, repo = this.repo): Promise<{ ok: true; out: string } | { ok: false; status: number; why: string }> {
    return new Promise(done => {
      const p = spawn(this.gh, ['api', '--hostname', 'github.com', ...(body === undefined ? [] : ['--method', 'PUT', '--input', '-']), ...(jq === null ? ['-H', 'Accept: application/vnd.github.raw+json'] : ['--jq', jq]), 'repos/' + repo + path], { stdio: ['pipe', 'pipe', 'pipe'], timeout: WAIT, env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' } });
      const out: Buffer[] = []; let size = 0, err = '';
      p.stdout.on('data', (d: Buffer) => { size += d.length; if (size <= MAX) out.push(d); else p.kill(); }); p.stderr.on('data', d => { if (err.length < 4096) err += d; });
      p.on('error', e => done({ ok: false, status: 0, why: 'gh did not start: ' + e.message }));
      p.on('close', (code, signal) => {
        if (size > MAX) return done({ ok: false, status: 0, why: 'the answer is over 12 MB' });
        if (code === 0) { const t = Buffer.concat(out).toString('utf8'); return done({ ok: true, out: jq === null ? t : t.trim() }); }
        const status = Number(/\(HTTP (\d{3})\)/.exec(err)?.[1] || 0);
        done({ ok: false, status, why: status === 401 || /gh auth login/.test(err) ? 'this computer is not signed in to GitHub: run gh auth login there' : status === 403 ? 'GitHub did not allow it' : status ? 'GitHub said ' + status : signal ? 'GitHub did not answer in time' : 'GitHub was not reached' });
      });
      p.stdin.on('error', () => { /* it ended before it read it: close says why */ }); p.stdin.end(body === undefined ? undefined : JSON.stringify(body));
    });
  }

  /* folder(path, repo) -> the plain files in a folder; one that is not there is empty */
  private async folder(path: string, repo = this.repo): Promise<Result<{ name: string; sha: string }[]>> {
    const r = await this.api('/contents/' + path, '[.[] | select(.type == "file") | {name, sha}]', undefined, repo); if (!r.ok) return r.status === 404 ? { ok: true, value: [] } : no(r.why);
    try { return { ok: true, value: JSON.parse(r.out) as { name: string; sha: string }[] }; } catch { return no('GitHub\'s answer did not read'); }
  }
  /* files, by what is in them (the sha GitHub names them by): one that did not change is not read again */
  private had = new Map<string, string>();
  private async text(path: string, sha: string, repo = this.repo): Promise<string | null> {
    const h = this.had.get(sha); if (h !== undefined) return h; const r = await this.api('/contents/' + path, null, undefined, repo); if (!r.ok) return null;
    const b = Buffer.from(r.out); if (createHash('sha1').update('blob ' + b.length + '\0').update(b).digest('hex') !== sha) return null;
    /* bound driven: what is kept is at most 32 MB */
    let n = b.length; for (const v of this.had.values()) n += v.length; if (n > 4 * MAX_APP) this.had.clear(); this.had.set(sha, r.out); return r.out;
  }
  private async note(path: string, sha: string, repo?: string): Promise<Record<string, unknown> | null> { const t = await this.text(path, sha, repo); try { const v: unknown = JSON.parse(t || ''); return v !== null && typeof v === 'object' ? v as Record<string, unknown> : null; } catch { return null; } }
  /* apps() -> the apps this person can open, and left: the ones that did not read. Strict fail and carry on: one that fails is left out alone */
  async apps(): Promise<Result<{ apps: Theirs[]; left: string[] }>> { const f = await this.find(); return f.ok ? { ok: true, value: { left: f.value.left, apps: f.value.apps.map(({ repo: _r, sha: _s, ...a }) => a) } } : f; }
  private async find(): Promise<Result<{ apps: Found[]; left: string[] }>> {
    const [mine, from, withs] = await Promise.all([this.folder('layouts'), this.folder('exp7-app-v1/from'), this.folder('exp7-app-v1/with')]); if (!mine.ok) return mine; if (!from.ok) return from; if (!withs.ok) return withs;
    const me = this.repo.split('/')[0].toLowerCase(), left: string[] = [], str = (v: unknown): v is string => typeof v === 'string', rows = <T>(l: T[], f: (x: T) => Promise<Found | null>, name: (x: T) => string) => Promise.all(l.map(async x => { const a = await f(x); if (!a) left.push(name(x)); return a; })).then(l => l.filter((a): a is Found => a !== null));
    const nameOf = async (app: string, sha: string, repo?: string): Promise<string | null> => { const v = await this.note('layouts/' + app + '.json', sha, repo); return v && v.format === APP_FORMAT && v.id === app && str(v.name) ? v.name : null; };
    const notes = (await Promise.all(withs.value.filter(f => /^w[0-9a-f]{16}\.json$/.test(f.name)).map(async f => ({ f, v: await this.note('exp7-app-v1/with/' + f.name, f.sha) })))), people = new Map<string, string[]>();
    const logins = (v: Record<string, unknown> | null) => (v && Array.isArray(v.people) ? v.people as { login?: unknown }[] : []).map(p => p && p.login).filter(str);
    for (const { v } of notes) if (v && Array.isArray(v.people) && str(v.app)) people.set(v.app, logins(v).filter(l => l.toLowerCase() !== me));
    const own = await rows(mine.value.filter(f => APP.test(f.name)), async f => {
      const app = f.name.slice(0, -5), n = from.value.find(x => x.name === f.name), [name, v] = await Promise.all([nameOf(app, f.sha), n ? this.note('exp7-app-v1/from/' + n.name, n.sha) : null]); if (name === null) return null;
      const by = v && str(v.from) && v.from.toLowerCase() !== me ? v.from : null, who = people.get(app); return { id: app, app, name, how: by ? 'copy' as const : 'own' as const, ...(by ? { by } : {}), ...(who?.length ? { people: who } : {}), repo: this.repo, sha: f.sha };
    }, f => f.name.slice(0, -5));
    const joined = await rows(notes.filter(n => !n.v || !n.v.people), async ({ f, v }) => {
      if (!v || !str(v.app) || !str(v.by) || !str(v.repo) || !str(v.id) || !APP.test(v.app + '.json') || !APP.test(v.id + '.json') || !REPO.test(v.by + '/' + v.repo)) return null; const repo = v.by + '/' + v.repo;
      /* the owner's own note says whether they still share it with this person */
      const [there, files] = await Promise.all([this.folder('exp7-app-v1/with', repo), this.folder('layouts', repo)]), n = there.ok ? there.value.find(x => x.name === f.name) : undefined, a = files.ok ? files.value.find(x => x.name === v.app + '.json') : undefined; if (!n || !a) return null;
      if (!logins(await this.note('exp7-app-v1/with/' + f.name, n.sha, repo)).some(l => l.toLowerCase() === me)) return null; const name = await nameOf(v.app, a.sha, repo); return name === null ? null : { id: v.id, app: v.app, name, how: 'together' as const, by: v.by, repo, sha: a.sha };
    }, ({ f, v }) => v && str(v.app) ? v.app + (str(v.by) ? ' (with ' + v.by + ')' : '') : f.name);
    return { ok: true, value: { left, apps: [...own, ...joined].sort((a, b) => a.name.localeCompare(b.name)) } };
  }
  /* here(layouts, a) -> the layout that is this app already: the one its owner's push comes from, or the one opened from it before */
  here(layouts: Layouts, a: Theirs): string | null { return a.how !== 'together' ? layouts.list().some(l => l.id === a.app) ? a.app : null : layouts.list().find(l => { const r = layouts.read(l.id); return r.ok && r.value.opened?.how === 'together' && r.value.opened.app === a.app && r.value.opened.by === a.by; })?.id ?? null; }
  /* open(layouts, id) -> the app as a layout here. One that is here already is opened as it is here, and nothing is written over it */
  open(layouts: Layouts, id: string): Promise<Result<Open>> { const r = this.busy.then(() => this.take(layouts, id)); this.busy = r.catch(() => null); return r; }
  private async take(layouts: Layouts, id: string): Promise<Result<Open>> {
    const f = await this.find(); if (!f.ok) return f; const a = f.value.apps.find(x => x.id === id); if (!a) return no(f.value.left.includes(id) ? 'the app ' + id + ' did not read' : 'there is no app ' + id + ' on the platform');
    const at = this.here(layouts, a); if (at !== null) { const r = layouts.read(at); return r.ok ? { ok: true, value: { read: r.value, left: [], was: 'here' } } : r; }
    const t = await this.text('layouts/' + a.app + '.json', a.sha, a.repo); if (t === null) return no('the app ' + id + ' could not be read');
    /* theirs gets an id none of his own apps has, so a push never lands on one */
    const r = layouts.open(t, { app: a.app, how: a.how, ...(a.by ? { by: a.by } : {}) }, a.how === 'together' ? f.value.apps.filter(x => x.how !== 'together').map(x => x.app) : []); return r.ok ? { ok: true, value: { ...r.value, was: 'new' } } : r;
  }

  /* push(layouts, id) -> the layout finished and put in the repo, one push after another. The same app again writes nothing. */
  push(layouts: Layouts, id: string): Promise<Result<Pushed>> { const r = this.busy.then(() => this.now(layouts, id)); this.busy = r.catch(() => null); return r; }
  private async now(layouts: Layouts, id: string): Promise<Result<Pushed>> {
    const f = layouts.finish(id); if (!f.ok) return f;
    const bytes = fs.readFileSync(f.value.file), sha = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex'), file = 'layouts/' + id + '.json';
    const name = (JSON.parse(bytes.toString('utf8')) as { name: string }).name;
    const repo = await this.api('', '[.default_branch, .private] | @json'); if (!repo.ok) return no(repo.status === 404 ? 'there is no repo ' + this.repo + ' that this computer\'s GitHub sign-in can see' : repo.why);
    const [branch, hidden] = JSON.parse(repo.out) as [string, boolean];
    const there = await this.api('/contents/' + file + '?ref=' + encodeURIComponent(branch), '.sha'); if (!there.ok && there.status !== 404) return no(there.why);
    const done = (was: Pushed['was']): Result<Pushed> => ({ ok: true, value: { repo: this.repo, file, name, was, public: !hidden, boxes: f.value.boxes, left: f.value.left, older: f.value.older, uses: f.value.uses, kinds: f.value.kinds } });
    if (there.ok && there.out === sha) return done('same');
    const put = await this.api('/contents/' + file, '.content.sha', { message: 'exp7 layout ' + id, content: bytes.toString('base64'), branch, ...(there.ok ? { sha: there.out } : {}) });
    if (!put.ok) return no(put.status === 409 || put.status === 422 ? 'the file changed in the repo meanwhile: push again' : put.why);
    return put.out === sha ? done(there.ok ? 'updated' : 'new') : no('GitHub has another file than the one sent: push again');
  }
}
