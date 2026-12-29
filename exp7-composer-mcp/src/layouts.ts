/* Layouts on disk: one folder per layout, under the data folder the server was started with.
 *   DIR/<layout id>/layout.json   (exp7-composer-layout/1)
 * Boxes get their own folders beside layout.json from step 3 (Send); step 1 holds the layout file only.
 * The fields follow the composer's view drafts (exp7-view-draft/6): a box is { id, name, box, depth } as a layer is, plus its
 * brief. Runs and stages are left out. Every check is the composer's own (Exp7ComposerGeometry): boardWhy, boxWhy, depthWhy.
 * Strict fail and carry on: a box that fails is left out of what is read and named with why; the rest is read. A write that
 * fails changes nothing on disk. A write keeps each box the file holds that failed to read, as it is, and is refused when the
 * file is no longer the one its writer read (rev). Writes are atomic (a file beside the target, then a rename) and never leave the layout's
 * folder. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import type { Geometry, Box, Board } from './geometry.js';

export const FORMAT = 'exp7-composer-layout/1';
/* bound driven: one layout file is at most 1 MiB, as the composer's bridge holds a draft (BRIDGE.MAX_FILE) */
export const MAX_FILE = 1048576;

export interface LayoutBox { id: string; name: string; box: Box; depth: number; brief: string }
export interface Layout { format: string; id: string; name: string; board: Board; boxes: LayoutBox[] }
export interface Failed { box: string; why: string }
/* what a read gives: the layout with every box that passed, each box that failed with why, and which file it was (rev, the
 * sha256 of its bytes) */
export interface Read { layout: Layout; failed: Failed[]; rev: string }
type Checked = Omit<Read, 'rev'>;

export type Result<T> = { ok: true; value: T } | { ok: false; why: string };
const fail = (why: string): { ok: false; why: string } => ({ ok: false, why });

function exactKeys(o: unknown, want: string[]): o is Record<string, unknown> {
  if (o === null || typeof o !== 'object' || Array.isArray(o)) return false;
  const k = Object.keys(o).sort();
  return k.length === want.length && want.slice().sort().every((w, i) => k[i] === w);
}

export class Layouts {
  readonly root: string;
  constructor(readonly G: Geometry, dir: string) {
    /* the data folder must already be there: the server makes no folder of its own choosing */
    const st = fs.statSync(dir, { throwIfNoEntry: false });
    if (!st || !st.isDirectory()) throw new Error('the data folder ' + dir + ' is not a folder that exists');
    this.root = fs.realpathSync(dir);
  }

  /* idWhy(id) -> null for a layout or box id the composer takes (IDS: a letter, then letters, digits or _, 40 at most) */
  idWhy(id: unknown, what: string): string | null {
    return typeof id === 'string' && this.G.IDS.test(id) ? null : what + ' id is a letter followed by letters, digits or _, 40 characters at most';
  }
  nameWhy(n: unknown, what: string): string | null {
    return typeof n === 'string' && n.trim().length > 0 && n.length <= this.G.NAME ? null : what + ' name is 1 to ' + this.G.NAME + ' characters';
  }

  /* folder(id) -> the layout's folder, checked to be a real folder directly inside the data folder (no link out) */
  private folder(id: string): Result<string> {
    const w = this.idWhy(id, 'a layout'); if (w) return fail(w);
    const p = path.join(this.root, id), st = fs.lstatSync(p, { throwIfNoEntry: false });
    if (!st) return fail('there is no layout ' + id);
    if (st.isSymbolicLink() || !st.isDirectory()) return fail('layout ' + id + ' is not a plain folder in the data folder');
    if (path.dirname(fs.realpathSync(p)) !== this.root) return fail('layout ' + id + ' is outside the data folder');
    return { ok: true, value: p };
  }

  /* boxWhy(b) -> null when b is exactly { id, name, box, depth, brief } with the composer's own box check */
  boxWhy(b: unknown): string | null {
    if (!exactKeys(b, ['id', 'name', 'box', 'depth', 'brief'])) return 'a box is exactly { id, name, box, depth, brief }';
    return this.idWhy(b.id, 'a box') || this.nameWhy(b.name, 'a box\'s') || this.G.boxWhy(b.box) ||
      (Number.isInteger(b.depth) && (b.depth as number) >= 1 ? null : 'a box\'s depth is a whole number from 1') ||
      (typeof b.brief === 'string' && b.brief.length <= this.G.BRIEF ? null : 'a box\'s brief is text of at most ' + this.G.BRIEF + ' characters');
  }

  /* check(x) -> the layout as read: the layout's own fields must pass, or nothing is read; each box passes or fails alone */
  check(x: unknown, id: string): Result<Checked> {
    if (!exactKeys(x, ['format', 'id', 'name', 'board', 'boxes'])) return fail('a layout is exactly { format, id, name, board, boxes }');
    if (x.format !== FORMAT) return fail('a layout\'s format is ' + FORMAT + ' (this file says ' + JSON.stringify(x.format) + ')');
    if (x.id !== id) return fail('the layout in folder ' + id + ' says its id is ' + JSON.stringify(x.id));
    const w = this.nameWhy(x.name, 'a layout\'s') || this.G.boardWhy(x.board) ||
      (Array.isArray(x.boxes) ? null : 'a layout\'s boxes are a list') ||
      ((x.boxes as unknown[]).length <= this.G.MAX ? null : 'a layout holds at most ' + this.G.MAX + ' boxes');
    if (w) return fail(w);
    const failed: Failed[] = [], boxes: LayoutBox[] = [], seen = new Set<string>();
    (x.boxes as unknown[]).forEach((b, i) => {
      const bid = b !== null && typeof b === 'object' && typeof (b as { id?: unknown }).id === 'string' ? (b as { id: string }).id : '#' + (i + 1);
      const why = this.boxWhy(b) || (seen.has(bid) ? 'box ' + bid + ' is in the layout twice' : null);
      if (why) failed.push({ box: bid, why }); else { boxes.push(b as LayoutBox); seen.add(bid); }
    });
    /* depths across the boxes that passed, by the composer's rule (highest first, 1 to K, no overlap on one depth) */
    const dw = boxes.length ? this.G.depthWhy(boxes) : null;
    if (dw) return fail('the boxes\' depths: ' + dw);
    return { ok: true, value: { layout: { format: FORMAT, id, name: x.name as string, board: x.board as Board, boxes }, failed } };
  }

  /* load(id) -> the layout's folder, its file as parsed JSON, and its rev */
  private load(id: string): Result<{ folder: string; x: unknown; rev: string }> {
    const f = this.folder(id); if (!f.ok) return f;
    const file = path.join(f.value, 'layout.json'), st = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!st || !st.isFile()) return fail('layout ' + id + ' has no layout.json');
    if (st.size > MAX_FILE) return fail('layout ' + id + '\'s layout.json is over ' + MAX_FILE + ' bytes');
    try {
      const bytes = fs.readFileSync(file);
      return { ok: true, value: { folder: f.value, x: JSON.parse(bytes.toString('utf8')), rev: createHash('sha256').update(bytes).digest('hex') } };
    } catch (e) { return fail('layout ' + id + '\'s layout.json is not JSON: ' + (e as Error).message); }
  }
  read(id: string): Result<Read> {
    const l = this.load(id); if (!l.ok) return l;
    const c = this.check(l.value.x, id); if (!c.ok) return c;
    return { ok: true, value: { ...c.value, rev: l.value.rev } };
  }

  /* write(layout, rev) -> the layout as read back; it must pass whole (no failed box) to be written, over the file that rev
   * names and no other: a screen that shows an older file can't write over what came after it. A box in the file that failed to
   * read is kept as it is, since no screen was shown it. */
  write(x: unknown, rev: string): Result<Read> {
    const id = x !== null && typeof x === 'object' ? (x as { id?: unknown }).id : undefined;
    if (typeof id !== 'string') return fail('a layout to save names its id');
    const now = this.load(id); if (!now.ok) return now;
    const c = this.check(x, id); if (!c.ok) return c;
    if (now.value.rev !== rev) return fail('layout ' + id + ' was changed after it was shown here.');
    if (c.value.failed.length) return fail('not saved: ' + c.value.failed.map(b => 'box ' + b.box + ': ' + b.why).join('; '));
    const held = this.check(now.value.x, id); if (!held.ok) return held;
    const boxes = held.value.failed.length ? keepFailed(c.value.layout.boxes, (now.value.x as Layout).boxes, held.value.layout.boxes) : c.value.layout.boxes;
    const whole = { ...c.value.layout, boxes }, back = this.check(whole, id);
    if (!back.ok || JSON.stringify(back.value.layout) !== JSON.stringify(c.value.layout)) return fail('not saved: a box that failed to read gets in the way of this layout');
    const text = JSON.stringify(whole, null, 2) + '\n';
    if (Buffer.byteLength(text) > MAX_FILE) return fail('not saved: the layout would be over ' + MAX_FILE + ' bytes');
    const w = atomicWrite(now.value.folder, 'layout.json', text); if (w) return fail('not saved: ' + w);
    return this.read(id);
  }

  /* create(id, name, box) -> a new layout folder holding a phone portrait artboard and one box (step 1 proves the host with
   * one box). An id already taken is refused: nothing is written over. */
  create(id: string, name: string, first: LayoutBox): Result<Read> {
    const w = this.idWhy(id, 'a layout') || this.nameWhy(name, 'a layout\'s'); if (w) return fail(w);
    const p = path.join(this.root, id);
    if (fs.lstatSync(p, { throwIfNoEntry: false })) return fail('layout ' + id + ' is already there');
    const layout: Layout = { format: FORMAT, id, name, board: { w: this.G.BOARD.first.w, h: this.G.BOARD.first.h }, boxes: [first] };
    const c = this.check(layout, id); if (!c.ok) return c;
    if (c.value.failed.length) return fail('not made: ' + c.value.failed.map(b => 'box ' + b.box + ': ' + b.why).join('; '));
    try { fs.mkdirSync(p); } catch (e) { return fail('layout ' + id + '\'s folder could not be made: ' + (e as Error).message); }
    const aw = atomicWrite(p, 'layout.json', JSON.stringify(layout, null, 2) + '\n');
    if (aw) { fs.rmSync(p, { recursive: true, force: true }); return fail('not made: ' + aw); }
    return this.read(id);
  }
}

/* keepFailed(boxes, was, read) -> boxes with every entry of was that is not in read (it failed) put back, untouched: before the
 * box it stood before, and always after a box of its own id, so the one that read before still reads. */
function keepFailed(boxes: LayoutBox[], was: unknown[], read: LayoutBox[]): LayoutBox[] {
  const out: unknown[] = boxes.slice(), passed = new Set<unknown>(read);
  const at = (id: unknown) => out.findIndex(b => boxes.includes(b as LayoutBox) && (b as LayoutBox).id === id);
  was.forEach((b, i) => {
    if (passed.has(b)) return;
    const next = was.slice(i + 1).find(n => passed.has(n) && at((n as LayoutBox).id) >= 0) as LayoutBox | undefined;
    const own = b !== null && typeof b === 'object' ? at((b as { id?: unknown }).id) : -1;
    out.splice(Math.max(next ? at(next.id) : out.length, own + 1), 0, b);
  });
  return out as LayoutBox[];
}

/* atomicWrite(folder, name, text) -> null, or why it failed. The text goes to a new file in the same folder, is flushed, then
 * renamed over the target, so a reader sees the old file or the new one, never part of one. The temporary file is removed when
 * anything fails. */
export function atomicWrite(folder: string, name: string, text: string): string | null {
  if (name !== path.basename(name) || name.startsWith('.')) return 'a file name is one plain name';
  const tmp = path.join(folder, '.' + name + '.' + process.pid + '.' + randomBytes(6).toString('hex') + '.tmp');
  let fd: number | null = null;
  try {
    fd = fs.openSync(tmp, 'wx', 0o644);
    fs.writeSync(fd, text); fs.fsyncSync(fd); fs.closeSync(fd); fd = null;
    fs.renameSync(tmp, path.join(folder, name));
    return null;
  } catch (e) {
    if (fd !== null) fs.closeSync(fd);
    fs.rmSync(tmp, { force: true });
    return (e as Error).message;
  }
}
