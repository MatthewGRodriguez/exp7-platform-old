/* Pushing an app: a finished layout, put in the person's own app repo, where the platform reads it (layouts/<id>.json; its Exp7LayoutApps).
 * Matthew 2026-12-29: "it needs to be a composer feature to be able to actually push an app to the users app repo for the platform".
 * GitHub's own program, gh, does it with the sign-in this computer has already. The composer never sees, asks for or keeps a key. It reaches the
 * one repo it was started with (--platform owner/name), and in it writes one file a push, by the layout's id. What is written is what
 * finish_layout makes: no brief, reference image or shared data. Nothing is taken away or written anywhere else. */
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import type { Layouts, Result } from './layouts.js';

export const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
export interface Pushed { repo: string; file: string; name: string; was: 'new' | 'updated' | 'same'; public: boolean; boxes: string[]; left: string[]; older: string[]; uses: string[]; kinds: string[] }
/* bound driven: one call to GitHub has 30 seconds, and an answer at most 1 MiB */
const WAIT = 30000, MAX = 1048576;
const no = (why: string): { ok: false; why: string } => ({ ok: false, why });

export class Platform {
  private busy: Promise<unknown> = Promise.resolve();
  constructor(readonly repo: string, private gh: string) {
    if (!REPO.test(repo)) throw new Error('--platform is the app repo, as owner/name');
    if (!fs.statSync(gh, { throwIfNoEntry: false })?.isFile()) throw new Error('--gh is where GitHub\'s program gh is: ' + gh + ' is not a file');
  }

  /* api(path, jq, body) -> what GitHub said, or the status it refused with (0: it was not reached) */
  private api(path: string, jq: string, body?: unknown): Promise<{ ok: true; out: string } | { ok: false; status: number; why: string }> {
    return new Promise(done => {
      const p = spawn(this.gh, ['api', '--hostname', 'github.com', ...(body === undefined ? [] : ['--method', 'PUT', '--input', '-']), '--jq', jq, 'repos/' + this.repo + path], { stdio: ['pipe', 'pipe', 'pipe'], timeout: WAIT, env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' } });
      let out = '', err = '';
      p.stdout.on('data', d => { if (out.length < MAX) out += d; }); p.stderr.on('data', d => { if (err.length < 4096) err += d; });
      p.on('error', e => done({ ok: false, status: 0, why: 'gh did not start: ' + e.message }));
      p.on('close', (code, signal) => {
        if (code === 0) return done({ ok: true, out: out.trim() });
        const status = Number(/\(HTTP (\d{3})\)/.exec(err)?.[1] || 0);
        done({ ok: false, status, why: status === 401 || /gh auth login/.test(err) ? 'this computer is not signed in to GitHub: run gh auth login there' : status === 403 ? 'GitHub did not allow it' : status ? 'GitHub said ' + status : signal ? 'GitHub did not answer in time' : 'GitHub was not reached' });
      });
      p.stdin.on('error', () => { /* it ended before it read it: close says why */ }); p.stdin.end(body === undefined ? undefined : JSON.stringify(body));
    });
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
