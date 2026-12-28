#!/usr/bin/env node
/* exp7-composer-mcp: the Exp7 composer as a local MCP app, over stdio.
 *   node dist/server.js --dir /path/to/composer-layouts
 * --dir is the folder the layouts live in; it must already exist. There is no default: without it the server does not start,
 * and says why on stderr. The screen (dist/composer.html) and the composer's functions (dist/composer-geometry.js) come from
 * npm run build. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { loadGeometry } from './geometry.js';
import { Layouts } from './layouts.js';
import { makeServer } from './composer.js';

function stop(why: string): never { process.stderr.write('exp7-composer-mcp: ' + why + '\n'); process.exit(1); }

const args = process.argv.slice(2), at = args.indexOf('--dir');
if (at < 0 || !args[at + 1]) stop('start it with --dir <folder>, the folder the layouts live in');
const G = await loadGeometry().catch((e: Error) => stop(e.message));
const layouts = (() => { try { return new Layouts(G, args[at + 1]); } catch (e) { return stop((e as Error).message); } })();
const screenFile = fileURLToPath(new URL('./composer.html', import.meta.url));
if (!fs.existsSync(screenFile)) stop(screenFile + ' is missing: run npm run build');
const screen = fs.readFileSync(screenFile, 'utf8');

serveStdio(() => makeServer(G, layouts, screen), { onerror: e => process.stderr.write('exp7-composer-mcp: ' + e.message + '\n') });
