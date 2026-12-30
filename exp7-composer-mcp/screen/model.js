/* Exp7ComposerModel: what the screen can do to a layout, with no page. Every change is an op, a plain object; run(G, layout, op)
 * gives the changed layout, the same layout when the op is already so, or a string saying why it can't be done. An op names what
 * it was made from (was), so the ops not saved yet can be run again on a layout that was changed elsewhere: each one works or
 * fails alone. Boxes are listed front first. G is Exp7ComposerGeometry. */
(function (root) {
  'use strict';
  function sorted(v) { return Array.isArray(v) ? v.map(sorted) : v !== null && typeof v === 'object' ? Object.keys(v).sort().reduce(function (o, k) { o[k] = sorted(v[k]); return o; }, {}) : v; }
  function same(a, b) { return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b)); }
  function boxOf(L, id) { return L.boxes.filter(function (b) { return b.id === id; })[0]; }
  function groupOf(L, id) { return (L.groups || []).filter(function (g) { return g.id === id; })[0]; }
  function members(L, gid) { return L.boxes.filter(function (b) { return b.group === gid; }); }
  /* pages: a layout with pages lists their ids, and each box is on one of them; a layout without is one page, '' here. pageOf(b):
   * the page a box is on. on(L, p): the boxes of page p, front first. The list and the depths run through the whole layout, so a
   * page keeps its order whatever happens on another */
  function pages(L) { return L.pages || ['']; }
  function pageOf(b) { return b.page === undefined ? '' : b.page; }
  function on(L, p) { return L.boxes.filter(function (b) { return pageOf(b) === p; }); }
  /* A group can have states (Matthew 2026-12-29: "a page like feature but for each individual layer / group"): a list of { id, name, brief? }, of which one is
   * shown, the first to begin with. A box of the group is in one of them (its state), or in every one (none). shows(L, b, at): whether box b is seen
   * when group g is at state at(g) */
  function statesOf(g) { return (g && g.states) || []; }
  function stateOf(g, id) { return statesOf(g).filter(function (s) { return s.id === id; })[0]; }
  function shows(L, b, at) { return b.state === undefined || at(groupOf(L, b.group)) === b.state; }
  /* paged(L, more): a layout without pages, on page1, with these after it. A page's brief is in briefs, by page id */
  function paged(L, more) { return Object.assign({}, L, { pages: ['page1'].concat(more), boxes: L.boxes.map(function (b) { return Object.assign({}, b, { page: 'page1' }); }) }); }
  function pageBrief(L, p) { return L.briefs && Object.prototype.hasOwnProperty.call(L.briefs, p) ? L.briefs[p] : ''; }
  function briefed(L, all) { var out = without(L, 'briefs'); if (Object.keys(all).length) out.briefs = all; return out; }
  /* pieces (screen/pieces.js): a box by another one (by, its id) is drawn by it, inside its page. That one is on the same page, and by none itself. piecesOf(L, id): the
   * pieces of box id, front first. drawers(L, b): the boxes that could draw b, which draws none itself */
  function piecesOf(L, id) { return L.boxes.filter(function (b) { return b.by === id; }); }
  function drawers(L, b) { return piecesOf(L, b.id).length ? [] : on(L, pageOf(b)).filter(function (h) { return h.id !== b.id && h.by === undefined; }); }
  function without(o, k) { var c = Object.assign({}, o); delete c[k]; return c; }

  /* built(G, L, boxes, groups): the layout with these boxes and groups. A group of fewer than 2 goes, one with states when it has none; a box is in no state its group has not, and by no box that can't draw it. Depths stay when the
   * composer takes them; else each box gets its own, in the order listed. */
  function built(G, L, boxes, groups) {
    var used = (groups || []).filter(function (g) { return boxes.filter(function (b) { return b.group === g.id; }).length > (statesOf(g).length ? 0 : 1); });
    boxes = boxes.map(function (b) { var g = used.filter(function (g) { return g.id === b.group; })[0]; if (b.group !== undefined && !g) b = without(b, 'group'); return b.state === undefined || stateOf(g, b.state) ? b : without(b, 'state'); });
    boxes = boxes.map(function (b) { return b.by === undefined || boxes.some(function (h) { return h.id === b.by && h.by === undefined && pageOf(h) === pageOf(b); }) ? b : without(b, 'by'); });
    var out = without(Object.assign({}, L, { boxes: boxes }), 'groups');
    if (used.length) out.groups = used;
    if (boxes.length && G.depthWhy(boxes) !== null) out.boxes = boxes.map(function (b, i) { return Object.assign({}, b, { depth: boxes.length - i }); });
    return out;
  }
  function put(G, L, id, f) { return built(G, L, L.boxes.map(function (b) { return b.id === id ? f(b) : b; }), L.groups); }
  /* units(boxes): one page's boxes as they are stacked: a box alone, or a run of one group's boxes */
  function units(boxes) {
    var out = [];
    boxes.forEach(function (b) { var u = out[out.length - 1]; if (b.group !== undefined && u && u.group === b.group) u.boxes.push(b); else out.push({ group: b.group, boxes: [b] }); });
    return out;
  }
  function flat(us) { return us.reduce(function (a, u) { return a.concat(u.boxes); }, []); }
  function swap(a, i, j) { var c = a.slice(), t = c[i]; c[i] = c[j]; c[j] = t; return c; }
  function moved(a, i, j) { var c = a.slice(), x = c.splice(i, 1)[0]; c.splice(j, 0, x); return c; }
  function newDepths(boxes) { return boxes.map(function (b, i) { return Object.assign({}, b, { depth: boxes.length - i }); }); }

  var OPS = {
    /* move { boxes: [{ id, was, to }] }: where boxes are, their size and turn */
    move: function (G, L, op) {
      var why = null, out = L.boxes.slice();
      op.boxes.forEach(function (m) {
        var i = out.findIndex(function (b) { return b.id === m.id; }); if (why) return;
        if (i < 0) { why = 'that box is gone'; return; }
        if (same(out[i].box, m.to)) return;
        if (!same(out[i].box, m.was)) { why = out[i].name + ' was moved elsewhere'; return; }
        why = G.boxWhy(m.to); if (!why) out[i] = Object.assign({}, out[i], { box: m.to });
      });
      return why || (same(out, L.boxes) ? L : built(G, L, out, L.groups));
    },
    /* text { id, field: name | brief, was, to } */
    text: function (G, L, op) {
      var b = boxOf(L, op.id); if (!b) return 'that box is gone';
      if (b[op.field] === op.to) return L;
      if (b[op.field] !== op.was) return 'the ' + op.field + ' of ' + b.name + ' was changed elsewhere';
      if (op.field === 'name' && (!op.to.trim() || op.to.length > G.NAME)) return 'a name is 1 to ' + G.NAME + ' characters';
      if (op.field === 'brief' && op.to.length > G.BRIEF) return 'a brief is at most ' + G.BRIEF + ' characters';
      return put(G, L, op.id, function (x) { var c = Object.assign({}, x); c[op.field] = op.to; return c; });
    },
    groupname: function (G, L, op) {
      var g = groupOf(L, op.id); if (!g) return 'that group is gone';
      if (g.name === op.to) return L;
      if (g.name !== op.was) return 'the name of ' + g.name + ' was changed elsewhere';
      if (!op.to.trim() || op.to.length > G.NAME) return 'a name is 1 to ' + G.NAME + ' characters';
      return Object.assign({}, L, { groups: L.groups.map(function (x) { return x.id === op.id ? Object.assign({}, x, { name: op.to }) : x; }) });
    },
    /* groupbrief { id, was, to }, pagebrief { id, was, to }: a brief for a whole group or page. An empty one goes. A layout without
     * pages (id '') gets page1 to put it on */
    groupbrief: function (G, L, op) {
      var g = groupOf(L, op.id), has = g && (g.brief || ''); if (!g) return 'that group is gone';
      if (has === op.to) return L;
      if (has !== op.was) return 'the brief of ' + g.name + ' was changed elsewhere';
      if (op.to.length > G.BRIEF) return 'a brief is at most ' + G.BRIEF + ' characters';
      return Object.assign({}, L, { groups: L.groups.map(function (x) { return x !== g ? x : op.to.trim() ? Object.assign({}, x, { brief: op.to }) : without(x, 'brief'); }) });
    },
    pagebrief: function (G, L, op) {
      if (pages(L).indexOf(op.id) < 0) return 'that page is gone';
      var has = pageBrief(L, op.id); if (has === op.to) return L;
      if (has !== op.was) return 'the brief of that page was changed elsewhere';
      if (op.to.length > G.BRIEF) return 'a brief is at most ' + G.BRIEF + ' characters';
      var out = L.pages ? L : paged(L, []), all = without(out.briefs || {}, op.id || 'page1'); if (op.to.trim()) all[op.id || 'page1'] = op.to;
      return briefed(out, all);
    },
    add: function (G, L, op) {
      if (boxOf(L, op.box.id)) return same(without(boxOf(L, op.box.id), 'depth'), without(op.box, 'depth')) ? L : 'there is another box ' + op.box.id;
      if (pages(L).indexOf(pageOf(op.box)) < 0) return 'the page of ' + op.box.name + ' is gone';
      if (op.box.group !== undefined && (!groupOf(L, op.box.group) || (op.box.state !== undefined && !stateOf(groupOf(L, op.box.group), op.box.state)))) return 'the state of ' + op.box.name + ' is gone';
      if (L.boxes.length >= G.MAX) return 'a layout holds at most ' + G.MAX + ' boxes';
      /* a box of a group goes in front of the group's, where they are */
      var at = op.box.group === undefined ? 0 : L.boxes.findIndex(function (b) { return b.group === op.box.group; }), out = L.boxes.slice(); out.splice(at, 0, op.box);
      return built(G, L, newDepths(out), L.groups);
    },
    remove: function (G, L, op) {
      var left = L.boxes.filter(function (b) { return op.ids.indexOf(b.id) < 0; });
      return left.length === L.boxes.length ? L : built(G, L, left, L.groups);
    },
    /* order { id | group, by: -1 forward | 1 backward }: past the next box or group on its page; a box in a group moves inside it */
    order: function (G, L, op) {
      var b = op.group !== undefined ? members(L, op.group)[0] : boxOf(L, op.id); if (!b) return 'that box is gone';
      var p = pageOf(b), us = units(on(L, p)), i = us.findIndex(function (u) { return op.group !== undefined ? u.group === op.group : u.boxes.some(function (b) { return b.id === op.id; }); });
      if (op.group === undefined && us[i].boxes.length > 1) {
        /* past the next one that can be seen with it: not one of another state */
        var j = us[i].boxes.findIndex(function (b) { return b.id === op.id; }), k = j + op.by, apart = function (x) { return x && x.state !== undefined && b.state !== undefined && x.state !== b.state; }; while (apart(us[i].boxes[k])) k += op.by;
        if (k < 0 || k >= us[i].boxes.length) return us[i].boxes[j].name + ' is already at the ' + (op.by < 0 ? 'front' : 'back') + ' of its group';
        us[i] = { group: us[i].group, boxes: moved(us[i].boxes, j, k) };
      } else {
        if (i + op.by < 0 || i + op.by >= us.length) return 'it is already at the ' + (op.by < 0 ? 'front' : 'back');
        us = swap(us, i, i + op.by);
      }
      /* the page's boxes, in their new order, in the places its boxes have in the whole list */
      var next = flat(us);
      return built(G, L, newDepths(L.boxes.map(function (x) { return pageOf(x) === p ? next.shift() : x; })), L.groups);
    },
    /* group { ids, group: { id, name }, state }: these boxes become one group, together where the front one is; with a group that is
     * there already, they join it, in this state of it */
    group: function (G, L, op) {
      var gone = op.ids.filter(function (id) { return !boxOf(L, id); }); if (gone.length) return 'a box of that group is gone';
      var into = groupOf(L, op.group.id), isIn = function (b) { return op.ids.indexOf(b.id) >= 0 || (into && b.group === into.id); };
      var all = L.boxes.filter(isIn).map(function (b) { return into && b.group === into.id ? b : Object.assign(without(b, 'state'), { group: op.group.id }, op.state === undefined ? {} : { state: op.state }); });
      if (all.length < 2) return 'a group is 2 boxes or more';
      if (all.some(function (b) { return pageOf(b) !== pageOf(all[0]); })) return 'a group is on one page';
      var at = L.boxes.findIndex(isIn), out = L.boxes.slice(0, at).concat(all, L.boxes.slice(at).filter(function (b) { return !isIn(b); }));
      return built(G, L, newDepths(out), (L.groups || []).concat(into ? [] : [op.group]));
    },
    /* split { id, boxes: [{ id, name, box: { x, y, w, h }, brief }], group: { id, name }, states: [{ page, brief, group: { id, name }, boxes }], first: { id, name }, own: [{ id, name, brief, boxes }] }: the box
     * becomes a group of these, front first, in its place in the list. Each is placed in the box's own pixels, from its top left corner. A state
     * that takes the box's place (a game's end, a settings screen) is a page of its own, after the box's, with its boxes a group there and a
     * brief that says when it shows. A state of a part, while the rest goes on (own: a level, a pause), is one of the group's states, after the one called first,
     * where the boxes are that are not in every state. The box's brief, with the changes asked for, is the first group's (the page's, when one box is all there
     * is); from says which box it was, with the names of its reference images, which are in that box's folder still, as is what was built for
     * it: it is on each new group, and on a new box that is in none of these. In a group they join that group (a group holds no group) */
    split: function (G, L, op) {
      var b = boxOf(L, op.id), all = op.boxes.concat.apply(op.boxes, op.states.concat(op.own).map(function (s) { return s.boxes; })), why = null, ids = L.boxes.map(function (x) { return x.id; }); if (!b) return 'there is no box ' + op.id;
      if (b.by !== undefined) return b.name + ' is a piece of ' + boxOf(L, b.by).name + ', and stays one box'; if (piecesOf(L, b.id).length) return b.name + ' draws its pieces, so it stays one box: give it more pieces instead';
      if (all.length < 2 || !op.boxes.length) return 'a box is split into 2 boxes or more, one at least on its own page';
      if (L.boxes.length - 1 + all.length > G.MAX) return 'a layout holds at most ' + G.MAX + ' boxes';
      if (pages(L).length + op.states.length > G.MAX) return 'a layout has at most ' + G.MAX + ' pages';
      all.forEach(function (p, i) {
        var x = p.box, is = 'box ' + (i + 1) + (p.name ? ' (' + p.name + ')' : ''); if (why) return;
        if (ids.indexOf(p.id) >= 0) why = 'there is another box ' + p.id;
        else if (!p.name.trim() || p.name.length > G.NAME) why = is + ': a name is 1 to ' + G.NAME + ' characters';
        else if (!p.brief.trim() || p.brief.length > G.BRIEF) why = is + ': a brief is 1 to ' + G.BRIEF + ' characters';
        else if (!(x.w >= 1 && x.h >= 1 && x.x >= 0 && x.y >= 0 && x.x + x.w <= b.box.w + 0.01 && x.y + x.h <= b.box.h + 0.01)) why = is + ' is not inside the box, which is ' + b.box.w + ' x ' + b.box.h;
        ids.push(p.id);
      });
      if (op.own.length && b.group !== undefined) return b.name + ' is in a group, which can hold no group with states: take it out of the group first';
      if (op.own.length && !op.first.name.trim()) return 'the first state needs a name';
      op.own.forEach(function (s, i) { var is = 'state ' + (i + 1) + ' of the group'; if (why) return; if (!s.boxes.length) why = is + ' has no box'; else if (!s.name.trim() || s.name.length > G.NAME) why = is + ': a name is 1 to ' + G.NAME + ' characters'; else if (!s.brief.trim() || s.brief.length > G.BRIEF) why = is + ': a brief is 1 to ' + G.BRIEF + ' characters'; });
      op.states.forEach(function (s, i) {
        var is = 'state ' + (i + 1) + (s.group.name ? ' (' + s.group.name + ')' : ''); if (why) return;
        if (!s.boxes.length) why = is + ' has no box'; else if (pages(L).indexOf(s.page) >= 0) why = 'there is another page ' + s.page;
        else if (!s.group.name.trim() || s.group.name.length > G.NAME) why = is + ': a name is 1 to ' + G.NAME + ' characters';
        else if (!s.brief.trim() || s.brief.length > G.BRIEF) why = is + ': a brief is 1 to ' + G.BRIEF + ' characters';
        else if (groupOf(L, s.group.id)) why = 'there is another group ' + s.group.id;
      });
      if (why) return why;
      if (op.states.length && !L.pages) { L = paged(L, []); b = boxOf(L, op.id); }
      var into = b.group, from = Object.assign({ box: b.id }, b.images ? { images: b.images } : {}), brief = b.brief.trim() ? b.brief : '', groups = L.groups || [];
      if (b.changes) brief = (brief ? brief + '\n\n' : '') + b.changes.map(function (c) { return '- ' + c; }).join('\n');
      if (into === undefined && groupOf(L, op.group.id)) return 'there is another group ' + op.group.id;
      function put(ps, page, gid, own, state) { return ps.map(function (p) { return Object.assign({ id: p.id, name: p.name, box: placed(G, b.box, p.box), depth: 1, brief: p.brief }, gid === undefined ? {} : { group: gid }, page === undefined ? {} : { page: page }, own ? { from: from } : {}, state === undefined || p.every ? {} : { state: state }); }); }
      var alone = into === undefined && op.boxes.length === 1 && !op.own.length, made = put(op.boxes, b.page, into !== undefined ? into : alone ? undefined : op.group.id, into !== undefined || alone, op.own.length ? op.first.id : b.state), briefs = Object.assign({}, L.briefs || {});
      if (alone && brief) { brief = (pageBrief(L, b.page) ? pageBrief(L, b.page) + '\n\n' : '') + brief; briefs[b.page] = brief; }
      if (into === undefined && brief.length > G.BRIEF) return 'the brief of ' + b.name + ' with its changes is over ' + G.BRIEF + ' characters';
      if (into === undefined && !alone) groups = groups.concat([Object.assign({ id: op.group.id, name: op.group.name }, brief ? { brief: brief } : {}, op.own.length ? { states: [op.first].concat(op.own.map(function (s) { return { id: s.id, name: s.name, brief: s.brief }; })) } : {}, { from: from })]);
      op.own.forEach(function (s) { made = made.concat(put(s.boxes, b.page, op.group.id, false, s.id)); });
      op.states.forEach(function (s) {
        var one = s.boxes.length === 1; made = made.concat(put(s.boxes, s.page, one ? undefined : s.group.id, one)); briefs[s.page] = s.brief;
        if (!one) groups = groups.concat([{ id: s.group.id, name: s.group.name, from: from }]);
      });
      var at = L.boxes.indexOf(b), out = L.boxes.slice(0, at).concat(made, L.boxes.slice(at + 1));
      if (op.states.length) { var n = L.pages.indexOf(b.page) + 1; L = Object.assign({}, L, { pages: L.pages.slice(0, n).concat(op.states.map(function (s) { return s.page; }), L.pages.slice(n)) }); }
      return built(G, briefed(L, briefs), newDepths(out), groups);
    },
    /* pieces { id, boxes: [{ id, name, box: { x, y, w, h }, brief, state }] }: the box stays, and draws these too: boxes right in front of it, in its group when it has
     * one, each in a state of it or in every one. Placed as split's are */
    pieces: function (G, L, op) {
      var h = boxOf(L, op.id), why = null, ids = L.boxes.map(function (x) { return x.id; }); if (!h) return 'there is no box ' + op.id;
      if (h.by !== undefined) return h.name + ' is a piece itself, so it draws none'; if (!op.boxes.length) return 'there is no piece';
      if (L.boxes.length + op.boxes.length > G.MAX) return 'a layout holds at most ' + G.MAX + ' boxes';
      op.boxes.forEach(function (p, i) {
        var x = p.box, is = 'piece ' + (i + 1) + (p.name ? ' (' + p.name + ')' : ''); if (why) return;
        if (ids.indexOf(p.id) >= 0) why = 'there is another box ' + p.id;
        else if (!p.name.trim() || p.name.length > G.NAME) why = is + ': a name is 1 to ' + G.NAME + ' characters';
        else if (!p.brief.trim() || p.brief.length > G.BRIEF) why = is + ': a brief is 1 to ' + G.BRIEF + ' characters';
        else if (!(x.w >= 1 && x.h >= 1 && x.x >= 0 && x.y >= 0 && x.x + x.w <= h.box.w + 0.01 && x.y + x.h <= h.box.h + 0.01)) why = is + ' is not inside the box, which is ' + h.box.w + ' x ' + h.box.h;
        else if (p.state !== undefined && !stateOf(groupOf(L, h.group), p.state)) why = is + ': its group has no state ' + p.state;
        ids.push(p.id);
      });
      if (why) return why;
      var made = op.boxes.map(function (p) { return Object.assign({ id: p.id, name: p.name, box: placed(G, h.box, p.box), depth: 1, brief: p.brief, by: h.id }, h.group === undefined ? {} : { group: h.group }, h.page === undefined ? {} : { page: h.page }, p.state === undefined ? {} : { state: p.state }); }), at = L.boxes.indexOf(h);
      return built(G, L, newDepths(L.boxes.slice(0, at).concat(made, L.boxes.slice(at))), L.groups);
    },
    /* drawnby { id, by }: the box a piece of that one, or, with no by, a box that shows itself */
    drawnby: function (G, L, op) {
      var b = boxOf(L, op.id); if (!b) return 'that box is gone'; if (b.by === op.by) return L;
      if (op.by !== undefined && !drawers(L, b).some(function (h) { return h.id === op.by; })) return boxOf(L, op.by) ? 'that box can\'t draw ' + b.name : 'that box is gone';
      return put(G, L, op.id, function (x) { return op.by === undefined ? without(x, 'by') : Object.assign({}, x, { by: op.by }); });
    },
    /* ungroup { group }, leave { id }: out of the group, standing where they stand (a box that leaves goes in front of it) */
    ungroup: function (G, L, op) { return groupOf(L, op.group) ? built(G, L, L.boxes.map(function (b) { return b.group === op.group ? without(without(b, 'group'), 'state') : b; }), L.groups) : L; },
    leave: function (G, L, op) {
      var b = boxOf(L, op.id); if (!b) return 'that box is gone'; if (b.group === undefined) return L;
      var at = L.boxes.findIndex(function (x) { return x.group === b.group; }), rest = L.boxes.filter(function (x) { return x.id !== b.id; });
      rest.splice(at, 0, without(without(b, 'group'), 'state'));
      return built(G, L, newDepths(rest), L.groups);
    },
    /* addstate { group: { id, name }, box, first, state }: one more state of the group, after the others, with nothing in it yet. The first time, the boxes there are go
     * in one called first. A box in no group (box) becomes a group of its own for it, with its name */
    addstate: function (G, L, op) {
      var g = groupOf(L, op.group.id), b = op.box !== undefined ? boxOf(L, op.box) : null; if (g && stateOf(g, op.state.id)) return L;
      if (!g && (!b || b.group !== undefined)) return op.box === undefined ? 'that group is gone' : b ? b.name + ' is in a group already' : 'that box is gone';
      if (statesOf(g).length >= G.MAX) return 'a group has at most ' + G.MAX + ' states';
      var next = Object.assign({}, g || op.group, { states: (statesOf(g).length ? g.states : [op.first]).concat([op.state]) }), isIn = function (x) { return g ? x.group === g.id : x === b; };
      return built(G, L, statesOf(g).length ? L.boxes : L.boxes.map(function (x) { return isIn(x) ? Object.assign({}, x, { group: next.id, state: op.first.id }) : x; }), g ? L.groups.map(function (x) { return x === g ? next : x; }) : (L.groups || []).concat([next]));
    },
    /* removestate { group, id, ids }: the state and its boxes, which are these. When one is left the group has no states, and its boxes are just its boxes */
    removestate: function (G, L, op) {
      var g = groupOf(L, op.group); if (!stateOf(g, op.id)) return L;
      var gone = members(L, g.id).filter(function (b) { return b.state === op.id; }), left = g.states.filter(function (s) { return s.id !== op.id; });
      if (gone.some(function (b) { return op.ids.indexOf(b.id) < 0; })) return 'a box was put in that state elsewhere, so it stays';
      var next = left.length > 1 ? Object.assign({}, g, { states: left }) : without(g, 'states'), rest = L.boxes.filter(function (b) { return gone.indexOf(b) < 0; });
      if (!rest.some(function (b) { return b.group === g.id; })) return 'the other states have no box, so this one stays';
      return built(G, L, rest, L.groups.map(function (x) { return x === g ? next : x; }));
    },
    /* statetext { group, id, field: name | brief, was, to }: an empty brief goes */
    statetext: function (G, L, op) {
      var g = groupOf(L, op.group), s = stateOf(g, op.id); if (!s) return 'that state is gone'; var has = s[op.field] || '';
      if (has === op.to) return L; if (has !== op.was) return 'the ' + op.field + ' of ' + s.name + ' was changed elsewhere';
      if (op.field === 'name' && (!op.to.trim() || op.to.length > G.NAME)) return 'a name is 1 to ' + G.NAME + ' characters';
      if (op.field === 'brief' && op.to.length > G.BRIEF) return 'a brief is at most ' + G.BRIEF + ' characters';
      var n = Object.assign({}, s); n[op.field] = op.to; if (op.field === 'brief' && !op.to.trim()) delete n.brief;
      return Object.assign({}, L, { groups: L.groups.map(function (x) { return x !== g ? x : Object.assign({}, g, { states: g.states.map(function (y) { return y === s ? n : y; }) }); }) });
    },
    /* instate { id, state }: the box in this state of its group; with none, in every state */
    instate: function (G, L, op) {
      var b = boxOf(L, op.id); if (!b) return 'that box is gone'; if (b.state === op.state) return L;
      if (op.state !== undefined && !stateOf(groupOf(L, b.group), op.state)) return 'that state is gone';
      return put(G, L, op.id, function (x) { return op.state === undefined ? without(x, 'state') : Object.assign({}, x, { state: op.state }); });
    },
    /* image { id, name, on: true | false }: a reference image's file name on or off a box */
    image: function (G, L, op) {
      var b = boxOf(L, op.id); if (!b) return 'that box is gone';
      var has = b.images || [], is = has.indexOf(op.name) >= 0; if (is === op.on) return L;
      if (op.on && has.length >= IMAGES) return 'a box has at most ' + IMAGES + ' reference images';
      var next = op.on ? has.concat([op.name]) : has.filter(function (n) { return n !== op.name; });
      return put(G, L, op.id, function (x) { return next.length ? Object.assign({}, x, { images: next }) : without(x, 'images'); });
    },
    /* ask { id, at, text }: one more change asked for, the at-th (0 first). unask { id, at, text }: that one taken back */
    ask: function (G, L, op) {
      var b = boxOf(L, op.id); if (!b) return 'that box is gone';
      var has = b.changes || []; if (has[op.at] === op.text) return L;
      if (!op.text.trim() || op.text.length > CHANGE) return 'a change is 1 to ' + CHANGE + ' characters';
      if (has.length >= CHANGES) return b.name + ' has ' + CHANGES + ' changes already: put them in its brief, and take them off here';
      return put(G, L, op.id, function (x) { return Object.assign({}, x, { changes: has.concat([op.text]) }); });
    },
    unask: function (G, L, op) {
      var b = boxOf(L, op.id); if (!b) return 'that box is gone';
      var has = b.changes || []; if (has[op.at] !== op.text) return 'the changes of ' + b.name + ' were changed elsewhere';
      var next = has.filter(function (c, i) { return i !== op.at; }); return put(G, L, op.id, function (x) { return next.length ? Object.assign({}, x, { changes: next }) : without(x, 'changes'); });
    },
    /* layoutname { was, to }: the layout's name, the app's on the platform */
    layoutname: function (G, L, op) {
      if (L.name === op.to) return L; if (L.name !== op.was) return 'the name of the layout was changed elsewhere';
      if (!op.to.trim() || op.to.length > G.NAME) return 'a name is 1 to ' + G.NAME + ' characters';
      return Object.assign({}, L, { name: op.to });
    },
    /* shape { keep }: on the platform the app keeps the artboard's shape; else it fills the window */
    shape: function (G, L, op) { return (L.shape === 'keep') === op.keep ? L : op.keep ? Object.assign({}, L, { shape: 'keep' }) : without(L, 'shape'); },
    /* addpage { id }: one more page, after the others, with nothing on it. The first time, the boxes there are go on page1 */
    addpage: function (G, L, op) {
      if (pages(L).indexOf(op.id) >= 0) return L;
      if (pages(L).length >= G.MAX) return 'a layout has at most ' + G.MAX + ' pages';
      return L.pages ? Object.assign({}, L, { pages: L.pages.concat([op.id]) }) : paged(L, [op.id]);
    },
    /* removepage { id, ids }: the page and its boxes, which are these; the last page stays */
    removepage: function (G, L, op) {
      if (!L.pages || L.pages.indexOf(op.id) < 0) return L;
      if (L.pages.length < 2) return 'a layout has one page or more';
      if (on(L, op.id).some(function (b) { return op.ids.indexOf(b.id) < 0; })) return 'a box was put on that page elsewhere, so it stays';
      return built(G, Object.assign({}, briefed(L, without(L.briefs || {}, op.id)), { pages: L.pages.filter(function (p) { return p !== op.id; }) }), L.boxes.filter(function (b) { return pageOf(b) !== op.id; }), L.groups);
    },
    /* restore { was, to }: undo, only on the layout it is an undo of */
    restore: function (G, L, op) { return same(L, op.to) ? L : same(L, op.was) ? op.to : 'the layout was changed elsewhere, so there is nothing to undo'; }
  };
  var IMAGES = 6, CHANGES = 12, CHANGE = 500;
  function run(G, L, op) { return OPS[op.do](G, L, op); }

  /* placed(G, x, p): p, in the pixels of box x from its top left corner, as a box on the artboard, turned as x is */
  function placed(G, x, p) {
    var t = x.turn * Math.PI / 180, dx = p.x + p.w / 2 - x.w / 2, dy = p.y + p.h / 2 - x.h / 2, cx = x.x + x.w / 2 + dx * Math.cos(t) - dy * Math.sin(t), cy = x.y + x.h / 2 + dx * Math.sin(t) + dy * Math.cos(t);
    return { x: G.snap(cx - p.w / 2, 0.01), y: G.snap(cy - p.h / 2, 0.01), w: G.snap(p.w, 0.01), h: G.snap(p.h, 0.01), turn: x.turn };
  }
  /* split(L, b, boxes, states, taken, first): the op that splits box b into these ({ name, box, brief, every }), and these states ({ name, brief, boxes, of }) on pages of
   * their own, or, of 'group', as states of its group, after the one called first, with ids that are free. taken: as added's */
  function split(L, b, boxes, states, taken, first) {
    var used = L.boxes.map(function (x) { return x.id; }).concat(taken), gs = (L.groups || []).map(function (g) { return g.id; }), ps = L.pages || ['page1'];
    function next(prefix, all) { var id = prefix + free(prefix, all); all.push(id); return id; } ps = ps.slice();
    function named(list) { return list.map(function (p) { return Object.assign({ id: next('box', used), name: p.name, box: p.box, brief: p.brief }, p.every ? { every: true } : {}); }); }
    var own = states.filter(function (s) { return s.of === 'group'; }), away = states.filter(function (s) { return s.of !== 'group'; });
    return { do: 'split', id: b.id, boxes: named(boxes), group: { id: next('group', gs), name: b.name }, first: { id: 'state1', name: first || 'State 1' }, own: own.map(function (s, i) { return { id: 'state' + (i + 2), name: s.name, brief: s.brief, boxes: named(s.boxes) }; }), states: away.map(function (s) { return { page: next('page', ps), brief: s.brief, group: { id: next('group', gs), name: s.name }, boxes: named(s.boxes) }; }) };
  }
  /* addPieces(L, h, list, taken): the op that gives box h these pieces, with ids that are free */
  function addPieces(L, h, list, taken) {
    var used = L.boxes.map(function (x) { return x.id; }).concat(taken);
    return { do: 'pieces', id: h.id, boxes: list.map(function (p) { var id = 'box' + free('box', used); used.push(id); return Object.assign({ id: id, name: p.name, box: p.box, brief: p.brief }, p.state === undefined ? {} : { state: p.state }); }) };
  }
  function free(prefix, taken) { for (var n = 1; ; n++) if (taken.indexOf(prefix + n) < 0) return n; }
  /* newPage(L): an id for one more page (page1 is the page a layout without pages is) */
  function newPage(L) { return 'page' + free('page', L.pages || ['page1']); }
  function newState(g) { var n = free('state', statesOf(g).length ? g.states.map(function (s) { return s.id; }) : ['state1']); return { id: 'state' + n, name: 'State ' + n }; }
  /* added(G, L, taken, page, group, state, by): a new box in the middle of the artboard, on this page (in this state of this group, a piece of box by, when given), off any box there that has its very place. taken: ids it can't have (a
   * box that failed to read, a box deleted before whose result is still there) */
  function added(G, L, taken, page, group, state, by) {
    var there = on(L, page), a = G.boardRect(L.board), n = free('box', L.boxes.map(function (b) { return b.id; }).concat(taken)), w = Math.min(600, a[2] / 2, a[3] / 2);
    var box = { x: G.snap((a[2] - w) / 2, 10), y: G.snap((a[3] - w) / 2, 10), w: G.snap(w, 10), h: G.snap(w, 10), turn: 0 };
    for (var i = 0; i < there.length && there.some(function (b) { return b.box.x === box.x && b.box.y === box.y; }); i++) box = Object.assign({}, box, { x: box.x + 50, y: box.y + 50 });
    return { do: 'add', box: Object.assign({ id: 'box' + n, name: 'Box ' + n, box: box, depth: 1, brief: '' }, page === '' ? {} : { page: page }, group === undefined ? {} : { group: group }, state === undefined ? {} : { state: state }, by === undefined ? {} : { by: by }) };
  }
  function newGroup(L) { var n = free('group', (L.groups || []).map(function (g) { return g.id; })); return { id: 'group' + n, name: 'Group ' + n }; }
  /* parked(G, L, b): no part of the box is on the artboard. back(G, L, b): the box moved just far enough to be on it whole
   * (or from its left and top edge, when it is bigger) */
  function parked(G, L, b) { var a = G.boardRect(L.board); return G.apart(b.box, { x: a[0], y: a[1], w: a[2] - a[0], h: a[3] - a[1], turn: 0 }); }
  function back(G, L, b) {
    var a = G.boardRect(L.board), r = G.reach([b.box]);
    function by(lo, hi, from, to) { return lo < from || hi - lo > to - from ? from - lo : hi > to ? to - hi : 0; }
    return Object.assign({}, b.box, { x: G.snap(b.box.x + by(r[0], r[2], a[0], a[2]), 0.01), y: G.snap(b.box.y + by(r[1], r[3], a[1], a[3]), 0.01) });
  }
  function noBrief(L) { return L.boxes.filter(function (b) { return !b.brief.trim(); }); }
  /* state(b, asks, results, changes): none (no brief), new (nothing built), change (built, but for changes asked for since), old (built
   * from another brief) or built */
  function state(b, asks, results, changes) { var r = Object.prototype.hasOwnProperty.call(results, b.id) ? results[b.id] : null; return !b.brief.trim() ? 'none' : !r ? 'new' : r.ask !== asks[b.id] ? changes && Object.prototype.hasOwnProperty.call(changes, b.id) ? 'change' : 'old' : 'built'; }
  function toBuild(L, asks, results, changes) { return L.boxes.filter(function (b) { var s = state(b, asks, results, changes); return s === 'new' || s === 'old' || s === 'change'; }); }
  /* sendText(L, asks, results, changes, only): the message Send posts: the boxes to build, the ones to change, the ones built from the brief they have now, and the
   * ones with no brief, which are skipped. only: the id of the one box it is about */
  function sendText(L, asks, results, changes, only) {
    function ids(bs) { return bs.map(function (b) { return b.id; }).join(', ') + '.'; }
    var is = function (b) { return state(b, asks, results, changes); }, all = toBuild(L, asks, results, changes).filter(function (b) { return !only || b.id === only; }), alter = all.filter(function (b) { return is(b) === 'change'; }), go = all.filter(function (b) { return is(b) !== 'change'; });
    var none = only ? [] : noBrief(L), done = only ? [] : L.boxes.filter(function (b) { return is(b) === 'built'; });
    return 'The Exp7 composer sent layout ' + L.id + ' (' + L.name + ').' + (go.length || !alter.length ? ' To build: ' + ids(go) : '') + (alter.length ? ' To change: ' + ids(alter) : '') + (done.length ? ' Built already: ' + ids(done) : '') + (none.length ? ' Skipped, with no brief: ' + ids(none) : '') + ' Read it with read_layout.';
  }
  /* splitText(L, b, results): the message Split into boxes posts: by what is built in the box, or by its brief when nothing is yet */
  function splitText(L, b, results) { return 'The Exp7 composer asks to split box ' + b.id + ' (' + b.name + ') of layout ' + L.id + ' (' + L.name + ') into a group of boxes, by ' + (Object.prototype.hasOwnProperty.call(results, b.id) ? 'what is built in it' : 'its brief') + '. Read it with read_layout, then use split_box, or add_pieces for what one box must draw.'; }
  /* boardFrame(G, L, w, h): the artboard, and only it, fitted in a stage w by h: a box dragged off it shrinks nothing */
  function boardFrame(G, L, w, h) { return G.frameOf({ name: L.name, layers: [], board: L.board }, [0, 0, w, h], null, 16); }
  root.Exp7ComposerModel = Object.freeze({ IMAGES: IMAGES, CHANGES: CHANGES, CHANGE: CHANGE, same: same, run: run, pages: pages, pageOf: pageOf, pageBrief: pageBrief, on: on, newPage: newPage, statesOf: statesOf, stateOf: stateOf, shows: shows, newState: newState, units: units, boxOf: boxOf, groupOf: groupOf, members: members, added: added, split: split, piecesOf: piecesOf, drawers: drawers, addPieces: addPieces, newGroup: newGroup, parked: parked, back: back, noBrief: noBrief, state: state, toBuild: toBuild, sendText: sendText, splitText: splitText, boardFrame: boardFrame });
})(globalThis);
