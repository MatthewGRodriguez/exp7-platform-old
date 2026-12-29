# exp7-composer-mcp: the Exp7 composer as an MCP app

Matthew's decision (2026-12-28): the composer becomes an MCP app that opens inside the agent's own chat. He draws boxes on an
artboard, names each and writes a short brief, and presses **Send**; the same agent builds what goes in them. The composer's
job is to hold what he decided: boxes, order, briefs and change requests.

This folder is **step 1, prove the host**: one artboard with one box he can drag, saved to a file through a tool, Fullscreen,
and Send, which posts a message the agent acts on. The web composer in `exp7-platform/exp7-platform-lean.html` is unchanged and
keeps working until Matthew says to retire it.

This is Exp7's own code in Exp7's independently maintained fork of Unreal Engine. It contains no engine code; the fork's
`LICENSE.md` and `LICENSE.txt` (the Unreal EULA) stay at the repository's root.

## What is here

| Path | What it is |
|---|---|
| `src/server.ts` | Starts the server over stdio: `node dist/server.js --dir <folder>`. |
| `src/composer.ts` | The tools and the screen resource. |
| `src/layouts.ts` | Layout files: one folder per layout, atomic writes, the composer's own checks. |
| `screen/composer.html`, `screen/screen.js` | The screen: plain HTML, one box dragged with the composer's own `moveBox`. |
| `build/extract-geometry.mjs` | Copies the composer's box and artboard functions out of the lean, word for word. |
| `build/build-screen.mjs` | Puts the screen, those functions and the MCP Apps SDK into one file, `dist/composer.html`. |

Built with `@modelcontextprotocol/server` 2.6.0 (the 2026-07-28 MCP spec) and `@modelcontextprotocol/ext-apps` 2.2.0. It uses
tools and resources only: no Roots, Sampling, Logging or HTTP+SSE. It answers a host that opens the 2026-07-28 way
(`server/discover`) and one that opens with a 2025-era `initialize`, since hosts today still send that.

### Tools

| Tool | Who calls it | What it does |
|---|---|---|
| `open_composer` | the agent | Shows the screen in the chat (`_meta.ui.resourceUri` = `ui://exp7-composer/composer.html`), opened on one layout. |
| `read_layout` | the agent and the screen | The layout's artboard and boxes, and each box that failed to read with why. |
| `create_layout` | the screen only (`visibility: ["app"]`) | Makes a new layout: phone portrait artboard, one box. |
| `save_layout` | the screen only (`visibility: ["app"]`) | Saves the whole layout, only if every check passes and the file is still the one the screen read (`rev`, the sha256 of its bytes, which every read gives). |

`write_result` comes with step 3 (Send builds the boxes) and `find_schedule` with step 5.

### Files

```
<data folder>/<layout id>/layout.json      exp7-composer-layout/1
```

```json
{ "format": "exp7-composer-layout/1", "id": "proof", "name": "proof", "board": { "w": 9, "h": 19.5 },
  "boxes": [ { "id": "box1", "name": "Box 1", "box": { "x": 300, "y": 300, "w": 600, "h": 600, "turn": 0 }, "depth": 1, "brief": "" } ] }
```

A box has the fields of a layer in the composer's view drafts (`exp7-view-draft/6`: id, name, box, depth) plus its brief; runs
and stages are left out. The artboard is 1200 units across with square rows, as in the composer. Boxes are listed top first.
Each box gets its own folder for its results from step 3 on. The format may still change before step 3.

### Rules it keeps

- **Strict fail and carry on.** A box that fails to read is left out and named with why; the other boxes read and show. A save
  that fails writes nothing and says why. There is no default value, placeholder or repair. A save keeps each box that failed to
  read in the file, in its place and as it was.
- **The newest layout wins.** A chat opened again shows the layout as it is now, not as it was then. A save made from an older
  file is refused, and the screen shows the file as it is; the drag has to be made again. Two servers writing in the same
  instant are not told apart.
- **The composer's own checks.** Boxes, artboards and depths are checked by `boxWhy`, `boardWhy` and `depthWhy` from the lean,
  and moved by its `moveBox` and `frameOf`. `dist/composer-geometry.js` names the lean's sha256 it was built from.
- **Bound driven.** At most 64 boxes, names 1 to 60 characters, briefs up to 2000, a layout file up to 1 MiB, a stage 480 px
  tall inline.
- **Files only.** The screen keeps nothing in the browser. Writes go to a file beside `layout.json` and are renamed over it, and
  never leave the layout's folder. The server makes no data folder of its own: it starts only with `--dir` naming one that
  exists.
- **Made-up data only** in this repository.

## Try it in Claude Desktop on your Mac

You need Node 22 or newer (`node --version`) and the fork on your Mac with `exp7-composer-mcp/` and
`exp7-platform/exp7-platform-lean.html` in it (the build reads the lean).

1. Install and build. `npm install` downloads the packages in `package.json` (the MCP SDK, zod, TypeScript, acorn and jsdom).

   ```
   cd <your exp7-platform folder>/exp7-composer-mcp
   npm install
   npm run build
   ```

2. Make a folder for layouts, for example:

   ```
   mkdir -p ~/Exp7/composer-layouts
   ```

3. Find node's full path with `which node`. Claude Desktop does not read your shell's PATH, so it needs the full path.

4. In Claude Desktop, open Settings, then Developer, then Edit Config. Add this under `mcpServers` in
   `claude_desktop_config.json` (keep any servers already there), with your own paths:

   ```json
   "exp7-composer": {
     "command": "/full/path/to/node",
     "args": ["/full/path/to/exp7-platform/exp7-composer-mcp/dist/server.js", "--dir", "/Users/<you>/Exp7/composer-layouts"]
   }
   ```

5. Quit Claude Desktop fully and open it again.

6. In a new chat, ask: "Open the Exp7 composer on layout proof."

### The five checks

1. **It loads from the local server.** The composer shows in the chat and offers "Make this layout". Press it: one box appears
   on a dashed phone-shaped artboard.
2. **How big it gets.** The grey line under the stage gives the stage's size, the window's size and the container size the host
   reported. Note it inline, press **Fullscreen**, and note it again.
3. **Dragging works.** Drag the box. It follows the pointer.
4. **It saves through a tool.** When you let go it says "Saved to proof/layout.json". Open
   `~/Exp7/composer-layouts/proof/layout.json` and see the box's new x and y; or close the chat, open a new one, open the
   composer on proof again, and see the box where you left it.
5. **It posts a message the agent acts on.** Press **Send**. A message appears in the chat naming layout proof and box1, and the
   agent reads the layout with `read_layout` and says where the box is.

If any check fails, note which and what you saw; the next step depends on it.

## Tests

The tests live in exp7-jrender, as all Exp7 tests do: from the repository's root,

```
node exp7-jrender/tests/run.mjs composermcp
```

after `npm install` and `npm run build` here. They check that the extracted functions give exactly what the lean's composer
gives, that the server answers both ways of opening and lists its tools and screen, that saves are whole or not at all and
stay in the data folder, and they run the built screen in jsdom against the real server through the SDK's own host side
(`AppBridge`): make a layout, drag the box, save it, go fullscreen, and Send. jsdom has no layout engine and no real pointer, so
the screen's size is given and the pointer events are synthetic. A real host is checked on your Mac.
