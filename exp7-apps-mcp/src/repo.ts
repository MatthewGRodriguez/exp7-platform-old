/* The person's app repo, read and never written, through GitHub's own program gh and the sign-in this computer has already. No key of GitHub's is seen, asked for or kept here. */
import fs from 'node:fs';
import { spawn } from 'node:child_process';

export const REPO = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
/* bound driven: one call has 30 seconds, and an answer at most 12 MiB (an app's file is at most 8) */
const WAIT = 30000, MAX = 12582912;
export type Got = { ok: true; text: string } | { ok: false; status: number; why: string };
export interface Entry { name: string; path: string; sha: string; type: string }

export class Repo {
  constructor(readonly name: string, private gh: string) {
    if (!REPO.test(name)) throw new Error('--platform is your app repo, as owner/name');
    if (!fs.statSync(gh, { throwIfNoEntry: false })?.isFile()) throw new Error('--gh is where GitHub\'s program gh is: ' + gh + ' is not a file');
  }
  private get(path: string, args: string[]): Promise<Got> {
    return new Promise(done => {
      const p = spawn(this.gh, ['api', '--hostname', 'github.com', '--method', 'GET', ...args, 'repos/' + this.name + '/contents/' + path], { stdio: ['ignore', 'pipe', 'pipe'], timeout: WAIT, env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' } });
      const out: Buffer[] = []; let size = 0, err = '';
      p.stdout.on('data', (d: Buffer) => { size += d.length; if (size <= MAX) out.push(d); else p.kill(); }); p.stderr.on('data', d => { if (err.length < 4096) err += d; });
      p.on('error', e => done({ ok: false, status: 0, why: 'gh did not start: ' + e.message }));
      p.on('close', (code, signal) => {
        if (size > MAX) return done({ ok: false, status: 0, why: 'the file is over 12 MB' });
        if (code === 0) return done({ ok: true, text: Buffer.concat(out).toString('utf8') });
        const status = Number(/\(HTTP (\d{3})\)/.exec(err)?.[1] || 0);
        done({ ok: false, status, why: status === 401 || /gh auth login/.test(err) ? 'this computer is not signed in to GitHub: run gh auth login there' : status === 404 ? 'it is not in ' + this.name : status === 403 ? 'GitHub did not allow it' : status ? 'GitHub said ' + status : signal ? 'GitHub did not answer in time' : 'GitHub was not reached' });
      });
    });
  }
  text(path: string): Promise<Got> { return this.get(path, ['-H', 'Accept: application/vnd.github.raw+json']); }
  /* list(path) -> what is in a folder, by name; a folder that is not there is empty */
  async list(path: string): Promise<{ ok: true; files: Entry[] } | { ok: false; why: string }> {
    const r = await this.get(path, ['--jq', '[.[] | {name, path, sha, type}]']); if (!r.ok) return r.status === 404 ? { ok: true, files: [] } : { ok: false, why: r.why };
    try { return { ok: true, files: JSON.parse(r.text) as Entry[] }; } catch { return { ok: false, why: 'GitHub\'s answer did not read' }; }
  }
}
