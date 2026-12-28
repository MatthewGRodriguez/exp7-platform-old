/* The composer's own box and artboard functions (Exp7ComposerGeometry), built from the lean by build/extract-geometry.mjs into
 * dist/composer-geometry.js. The server checks every box with them; the screen moves boxes with them. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface Box { x: number; y: number; w: number; h: number; turn: number }
export interface Board { w: number; h: number }
export interface Frame { s: number; ox: number; oy: number }
export interface View { name: string; layers: { id: string; box: Box; depth: number }[]; board: Board }
export interface Geometry {
  LEAN_SHA256: string; ID: string; VERSION: number; MAX: number; NAME: number; BRIEF: number; IDS: RegExp;
  BOARD: { across: number; columns: number; part: number; tall: number; first: Board; presets: { id: string; name: string; w: number; h: number }[] };
  BOX: { max: number };
  boardWhy(b: unknown): string | null;
  boardRect(b: Board): [number, number, number, number];
  boxWhy(b: unknown): string | null;
  depthWhy(layers: { id: string; box: Box; depth: number }[]): string | null;
  newBox(v: { board: Board }): Box;
  snap(v: number, step: number): number;
  frameOf(v: View, rect: [number, number, number, number]): Frame | null;
  moveBox(b0: Box, f: Frame, from: [number, number], to: [number, number], step: number): Box;
}

export const GEOMETRY_FILE = fileURLToPath(new URL('./composer-geometry.js', import.meta.url));

/* loadGeometry() -> the functions, or a thrown error saying the build is missing (the server does not start without them) */
export async function loadGeometry(): Promise<Geometry> {
  if (!fs.existsSync(GEOMETRY_FILE)) throw new Error(GEOMETRY_FILE + ' is missing: run npm run build');
  await import(new URL('./composer-geometry.js', import.meta.url).href);
  const G = (globalThis as { Exp7ComposerGeometry?: Geometry }).Exp7ComposerGeometry;
  if (!G) throw new Error(GEOMETRY_FILE + ' did not set Exp7ComposerGeometry: run npm run build');
  return G;
}
