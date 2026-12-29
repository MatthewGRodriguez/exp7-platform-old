/* The composer's screen, step 1 (prove the host): one layout's artboard and its boxes, a box dragged with the composer's own
 * moveBox and saved through the server's save_layout tool when it is let go, Fullscreen, and Send, which posts a message into
 * the chat naming the layout and its boxes for the agent to read with read_layout.
 * Nothing is kept in the browser: the layout shown is always what the server last read or saved. A save the server refuses
 * changes nothing on disk; the screen says why and shows the file as it is. A save names the file it was made from (rev), so a
 * screen that shows an older layout can't write over a newer one; and a chat opened again shows the file as it is now, not as
 * the tool result in the chat has it.
 * Nothing is drawn again while a box is held: it would take the held box off the page and its drag would never end.
 * Exp7ComposerScreen (the pure part) is also loaded by the tests in Node. */
(function (root) {
  'use strict';
  /* viewOf(layout) -> the layout as the composer's functions take a view: { name, layers, board } */
  function viewOf(layout) { return { name: layout.name, layers: layout.boxes, board: layout.board }; }
  /* place(G, layout, w, h) -> where everything shows on a stage w by h pixels: the frame (composer frameOf: the artboard and
   * every box shrunk to fit, centred, never grown), the artboard's rectangle, and each box's rectangle before it turns */
  function place(G, layout, w, h) {
    var f = G.frameOf(viewOf(layout), [0, 0, w, h]); if (f === null) return null;
    var a = G.boardRect(layout.board);
    return { frame: f, board: { left: f.ox + a[0] * f.s, top: f.oy + a[1] * f.s, width: (a[2] - a[0]) * f.s, height: (a[3] - a[1]) * f.s },
      boxes: layout.boxes.map(function (b) { return { id: b.id, name: b.name, depth: b.depth, left: f.ox + b.box.x * f.s, top: f.oy + b.box.y * f.s, width: b.box.w * f.s, height: b.box.h * f.s, turn: b.box.turn }; }) };
  }
  /* withBox(layout, id, box) -> a copy of the layout with box id's box changed */
  function withBox(layout, id, box) {
    return { format: layout.format, id: layout.id, name: layout.name, board: { w: layout.board.w, h: layout.board.h },
      boxes: layout.boxes.map(function (b) { return b.id === id ? { id: b.id, name: b.name, box: box, depth: b.depth, brief: b.brief } : b; }) };
  }
  /* sendText(layout) -> the message Send posts into the chat: the layout and its boxes by id; the agent reads the rest */
  function sendText(layout) {
    return 'The Exp7 composer sent layout ' + layout.id + ' (' + layout.name + ') with ' + layout.boxes.length + (layout.boxes.length === 1 ? ' box: ' : ' boxes: ') +
      layout.boxes.map(function (b) { return b.id; }).join(', ') + '. Read it with read_layout.';
  }
  root.Exp7ComposerScreen = Object.freeze({ viewOf: viewOf, place: place, withBox: withBox, sendText: sendText });
})(globalThis);

/* the page: only in a browser, with the SDK loaded */
if (typeof document !== 'undefined') (function () {
  'use strict';
  var G = globalThis.Exp7ComposerGeometry, S = globalThis.Exp7ComposerScreen, M = globalThis.Exp7McpApps;
  var $ = function (id) { return document.getElementById(id); };
  var INLINE_H = 480; /* bound driven: the stage is this tall inline; fullscreen gives it the rest of the window */
  /* rev: the file the layout shown was read from; saves: how many saves were asked for, so an older read is told apart */
  var st = { layout: null, failed: [], rev: null, saves: 0, open: null, mode: 'inline', drag: null, saving: false, queued: null, dirty: false };
  var app = new M.App({ name: 'Exp7 composer', version: '0.1.1' }, {}, { autoResize: true });

  function say(t, bad) { $('status').textContent = t; $('status').className = bad ? 'bad' : ''; }
  function stageH() { return st.mode === 'fullscreen' ? Math.max(120, window.innerHeight - $('bar').offsetHeight - $('status').offsetHeight - $('size').offsetHeight) : INLINE_H; }
  function sizeLine() {
    var c = app.getHostContext(), d = c && c.containerDimensions ? JSON.stringify(c.containerDimensions) : 'none given';
    $('size').textContent = 'Shown ' + st.mode + ': stage ' + $('stage').clientWidth + ' × ' + $('stage').clientHeight + ' px, window ' + window.innerWidth + ' × ' + window.innerHeight + ' px; host container ' + d + '.';
  }

  function leftOut() { return st.failed.length ? 'Left out: ' + st.failed.map(function (b) { return 'box ' + b.box + ', ' + b.why; }).join('; ') : ''; }
  /* show(read): the file as it is; a box being dragged is let go, since what it was dragged from is gone */
  function show(read) {
    st.drag = null; st.rev = read.rev; st.layout = read.layout; st.failed = read.failed; st.open = read.layout.id;
    $('name').textContent = read.layout.name + ' (' + read.layout.id + ')';
    $('make').hidden = true; $('stage').hidden = false; $('send').hidden = false; $('mode').hidden = false;
    draw();
    if (read.failed.length) say(leftOut(), true);
  }
  function draw() {
    if (st.drag) return; /* letting go draws */
    var stage = $('stage'); stage.style.height = stageH() + 'px';
    var p = S.place(G, st.layout, stage.clientWidth, stage.clientHeight), board = $('board');
    Array.prototype.slice.call(stage.querySelectorAll('.box')).forEach(function (e) { e.remove(); });
    if (p === null) { say('This layout has nothing to show.', true); return; }
    st.frame = p.frame;
    Object.assign(board.style, { left: p.board.left + 'px', top: p.board.top + 'px', width: p.board.width + 'px', height: p.board.height + 'px' });
    /* boxes are top first; a lower depth is drawn first so a higher one sits in front */
    p.boxes.slice().reverse().forEach(function (b) {
      var e = document.createElement('div'); e.className = 'box' + ''; e.dataset.id = b.id; e.textContent = b.name;
      Object.assign(e.style, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', transform: 'rotate(' + b.turn + 'deg)' });
      e.addEventListener('pointerdown', grab);
      stage.appendChild(e);
    });
    sizeLine();
  }

  function point(ev) { var r = $('stage').getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; }
  function grab(ev) {
    if (st.drag) return;
    var id = ev.currentTarget.dataset.id, b = st.layout.boxes.filter(function (x) { return x.id === id; })[0];
    st.drag = { id: id, b0: b.box, f: st.frame, from: point(ev), before: st.layout };
    ev.currentTarget.classList.add('dragging'); ev.currentTarget.setPointerCapture(ev.pointerId);
    ev.currentTarget.addEventListener('pointermove', move); ev.currentTarget.addEventListener('pointerup', drop); ev.currentTarget.addEventListener('pointercancel', cancel);
    ev.preventDefault();
  }
  function move(ev) {
    var d = st.drag; if (!d) return;
    /* the composer's own move: screen pixels to artboard units through the frame the drag started in; no grid in step 1 */
    var nb = G.moveBox(d.b0, d.f, d.from, point(ev), 0), e = ev.currentTarget;
    st.layout = S.withBox(st.layout, d.id, nb);
    e.style.left = (d.f.ox + nb.x * d.f.s) + 'px'; e.style.top = (d.f.oy + nb.y * d.f.s) + 'px';
  }
  function end(e) { e.removeEventListener('pointermove', move); e.removeEventListener('pointerup', drop); e.removeEventListener('pointercancel', cancel); }
  function drop(ev) {
    var d = st.drag; end(ev.currentTarget); if (!d) return;
    move(ev); st.drag = null;
    var b = st.layout.boxes.filter(function (x) { return x.id === d.id; })[0].box, still = b.x === d.b0.x && b.y === d.b0.y;
    if (still) st.layout = d.before; /* a press that moves nothing saves nothing */
    draw(); if (!still) save(st.layout);
  }
  function cancel(ev) { var d = st.drag; end(ev.currentTarget); if (!d) return; st.layout = d.before; st.drag = null; draw(); }

  /* save(layout): one save at a time; while one is out, only the newest waiting layout is sent after it */
  function save(layout) {
    st.dirty = true; st.saves++;
    if (st.saving) { st.queued = layout; return; }
    st.saving = true; say('Saving…');
    app.callServerTool({ name: 'save_layout', arguments: { layout: layout, rev: st.rev } }).then(function (r) {
      st.saving = false;
      if (r.isError) { reread('Not saved: ' + text(r) + ' This is the layout as it is now.'); return; }
      st.rev = r.structuredContent.rev; st.failed = r.structuredContent.failed;
      if (st.queued) { var q = st.queued; st.queued = null; save(q); return; }
      else { st.dirty = false; if (!st.drag) show(r.structuredContent); say('Saved to ' + layout.id + '/layout.json.' + (st.failed.length ? ' ' + leftOut() + ' (kept in the file as it is).' : ''), st.failed.length > 0); }
    }, function (e) { st.saving = false; reread('Not saved: the host did not pass the save on (' + e.message + ').'); });
  }
  /* reread(why): after a save that failed, the file as it is, and why */
  function reread(why) {
    st.queued = null; say(why, true);
    app.callServerTool({ name: 'read_layout', arguments: { layout: st.open } }).then(function (r) {
      if (r.isError) say('Could not read ' + st.open + ' back: ' + text(r), true); else { st.dirty = false; show(r.structuredContent); say(why + (st.failed.length ? ' ' + leftOut() : ''), true); }
    }, function (e) { say('Could not read ' + st.open + ' back: ' + e.message, true); });
  }
  function text(r) { return (r.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join(' '); }

  /* opened(r): the tool result the host gives. A chat opened again gives the result it had then, so the file is read too, and
   * shown when it is another one by now (unless a save was asked for meanwhile: that says for itself whether it was taken). */
  function opened(r) {
    show1(r);
    if (!st.open) return;
    var saves = st.saves, rev = st.rev;
    app.callServerTool({ name: 'read_layout', arguments: { layout: st.open } }).then(function (n) {
      if (n.isError || st.saves !== saves || st.rev !== rev || n.structuredContent.rev === rev) return;
      show(n.structuredContent); if (!st.failed.length) say('Drag the box. It is saved when you let go.');
    }, function (e) { say('Could not check that this is the latest layout: ' + e.message, true); });
  }
  function show1(r) {
    var sc = r && r.structuredContent;
    if (sc && sc.layout) { show(sc); if (!sc.failed.length) say('Drag the box. It is saved when you let go.'); return; }
    if (sc && sc.open) { st.open = sc.open; $('stage').hidden = true; $('send').hidden = true; $('make').hidden = false; $('makeWhy').textContent = 'Layout ' + sc.open + ' did not read: ' + sc.why; say(''); return; }
    say('The composer opened without a layout: ' + text(r), true);
  }
  $('makeIt').addEventListener('click', function () {
    say('Making ' + st.open + '…');
    app.callServerTool({ name: 'create_layout', arguments: { layout: st.open, name: st.open } }).then(function (r) {
      if (r.isError) say('Not made: ' + text(r), true); else { show(r.structuredContent); if (!r.structuredContent.failed.length) say('Made ' + st.open + '. Drag the box. It is saved when you let go.'); }
    }, function (e) { say('Not made: ' + e.message, true); });
  });
  $('mode').addEventListener('click', function () {
    var want = st.mode === 'fullscreen' ? 'inline' : 'fullscreen';
    app.requestDisplayMode({ mode: want }).then(function (r) { setMode(r.mode); if (r.mode !== want) say('The host kept the composer ' + r.mode + '.', true); },
      function (e) { say('The host did not change the display mode: ' + e.message, true); });
  });
  $('send').addEventListener('click', function () {
    if (st.dirty) { say('Wait for the save to finish, then Send.', true); return; }
    var t = S.sendText(st.layout);
    app.sendMessage({ role: 'user', content: [{ type: 'text', text: t }] }).then(function (r) {
      say(r && r.isError ? 'The host did not take the message.' : 'Sent: ' + t, r && r.isError);
    }, function (e) { say('The host did not take the message: ' + e.message, true); });
  });
  function setMode(m) { st.mode = m; $('mode').textContent = m === 'fullscreen' ? 'Inline' : 'Fullscreen'; if (st.layout) draw(); }

  app.ontoolinput = function (p) { if (p && p.arguments && typeof p.arguments.layout === 'string' && !st.layout) say('Opening ' + p.arguments.layout + '…'); };
  app.ontoolresult = opened;
  app.onhostcontextchanged = function (c) { if (c.theme) M.applyDocumentTheme(c.theme); if (c.displayMode) setMode(c.displayMode); else if (st.layout) draw(); };
  window.addEventListener('resize', function () { if (st.layout) draw(); });
  app.connect().then(function () {
    var c = app.getHostContext(); if (c && c.theme) M.applyDocumentTheme(c.theme); if (c && c.displayMode) st.mode = c.displayMode;
    if (!st.layout && !st.open) say('Connected. Waiting for the layout…');
    sizeLine();
  }, function (e) { say('Could not connect to the host: ' + e.message, true); });
})();
