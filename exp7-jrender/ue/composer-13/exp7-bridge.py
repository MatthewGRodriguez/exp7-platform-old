#!/usr/bin/env python3
# Exp7 bridge for composer 13 (exp7-bridge/1). It links the Exp7 composer, open in a browser on this computer, to the
# view drafts kept in a folder on this computer and the app drafts kept in FOLDER/apps (an app's circuit, the parts it owns,
# its screens and, for an instance, its art, changed by the agent), and gives the composer the art files the agent made there (FOLDER/art/VIEW/LAYER/RUN/...) to
# send with a view. It never reads or writes the atlas repo, and listens only on this
# computer (127.0.0.1). Python 3.8 or later, standard library only. Strict fail and carry on: a request that is wrong
# fails alone and the bridge keeps serving; a bridge that can't start (the port is taken, the folder can't be made, the
# code file is not one) stops with a line saying why.
#   python3 exp7-bridge.py [--dir FOLDER]     (FOLDER defaults to ~/Exp7/drafts)
#   python3 exp7-bridge.py --watch [--wait SECONDS] [--dir FOLDER]
#     (1.8.212) waits until the drafts leave the agent work: a stage the person approved (the next one is the agent's), a
#     change they asked for, a new brief, an app's stage the same way (composer 12), its result once every stage is
#     approved, or an ask on its result. It prints { "waiting": [...] } and exits 0 as soon as
#     there is some it has not told of before, or prints { "waiting": [] } and exits 3 after SECONDS (default 540, 1 to
#     3600). It only reads FOLDER (and keeps what it told of in FOLDER/.exp7-watch-seen.json); it never serves.
import argparse, hashlib, hmac, json, os, re, secrets, sys, time
from http.server import BaseHTTPRequestHandler, HTTPServer

COMPOSER = 13                    # the composer version this bridge is for; the composer refuses any other
PORT = 47807
MAX_FILE = 1024 * 1024           # a draft is at most 1 MiB
MAX_DRAFTS = 64                  # at most 64 drafts are listed, in name order (and at most 64 app drafts)
MAX_ART = 2 * 1024 * 1024        # an art file is at most 2 MiB
ID = re.compile(r'^[A-Za-z][A-Za-z0-9_]{0,39}$')
PART = re.compile(r'^[A-Za-z0-9_][A-Za-z0-9_.\-]{0,199}$')   # one part of an art file's path: never . or ..
CODE = re.compile(r'^[0-9A-F]{4}-[0-9A-F]{4}$')
HOSTS = ('127.0.0.1:%d' % PORT, 'localhost:%d' % PORT)


def stop(why):
    print('Exp7 bridge did not start: ' + why, file=sys.stderr)
    sys.exit(1)


def bridge_code(folder):
    """The bridge code, made once and kept in FOLDER/.exp7-bridge-code, so the composer needs it typed only once."""
    path = os.path.join(folder, '.exp7-bridge-code')
    if os.path.exists(path):
        with open(path, 'r', encoding='ascii') as f:
            code = f.read().strip()
        if not CODE.match(code):
            stop(path + ' is not a bridge code (XXXX-XXXX); delete it to make a new one')
        return code
    raw = secrets.token_hex(4).upper()
    code = raw[:4] + '-' + raw[4:]
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w', encoding='ascii') as f:
        f.write(code + '\n')
    return code


def handler(folder, code):
    class Bridge(BaseHTTPRequestHandler):
        server_version = 'Exp7Bridge/1'

        def log_message(self, *args):
            pass

        def cors(self):
            origin = self.headers.get('Origin')
            if origin is not None:
                self.send_header('Access-Control-Allow-Origin', origin)
                self.send_header('Vary', 'Origin')

        def reply(self, status, body, kind='application/json'):
            data = body if isinstance(body, bytes) else json.dumps(body).encode('utf-8')
            self.send_response(status)
            self.cors()
            self.send_header('Content-Type', kind)
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(data)

        def allowed(self):
            """Only this computer's own names (no other site's name pointed here), and only with the bridge code."""
            if self.headers.get('Host') not in HOSTS:
                self.reply(403, {'error': 'host'})
                return False
            given = self.headers.get('X-Exp7-Bridge')
            if given is None or not hmac.compare_digest(given.encode('utf-8'), code.encode('ascii')):
                self.reply(403, {'error': 'code'})
                return False
            return True

        def draft_path(self):
            """/drafts/ID is a view draft, FOLDER/ID.json; /apps/ID an app draft, FOLDER/apps/ID.json (composer 9)."""
            m = re.match(r'^/(drafts|apps)/([^/?#]+)$', self.path)
            if m is None or not ID.match(m.group(2)):
                self.reply(404, {'error': 'no such draft'})
                return None
            where = folder if m.group(1) == 'drafts' else os.path.join(folder, 'apps')
            return m.group(2), os.path.join(where, m.group(2) + '.json'), m.group(1), where

        def art(self):
            """GET /art/VIEW/LAYER/RUN/PATH: an art file the agent made for a layer's run, as bytes; only inside FOLDER/art."""
            parts = self.path[len('/art/'):].split('/')
            if len(self.path) > 600 or len(parts) < 4 or not all(ID.match(p) for p in parts[:3]) or not all(PART.match(p) for p in parts[3:]):
                return self.reply(404, {'error': 'no such art file'})
            base = os.path.realpath(os.path.join(folder, 'art'))
            path = os.path.realpath(os.path.join(base, *parts))
            if not path.startswith(base + os.sep) or not os.path.isfile(path):
                return self.reply(404, {'error': 'no such art file'})
            if os.path.getsize(path) > MAX_ART:
                return self.reply(413, {'error': 'an art file is at most 2 MiB'})
            with open(path, 'rb') as f:
                return self.reply(200, f.read(), 'application/octet-stream')

        def do_OPTIONS(self):
            if self.headers.get('Host') not in HOSTS:
                return self.reply(403, {'error': 'host'})
            self.send_response(204)
            self.cors()
            self.send_header('Access-Control-Allow-Methods', 'GET, PUT, DELETE')
            self.send_header('Access-Control-Allow-Headers', 'X-Exp7-Bridge, Content-Type')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
            self.send_header('Access-Control-Max-Age', '600')
            self.send_header('Content-Length', '0')
            self.end_headers()

        def do_GET(self):
            if not self.allowed():
                return
            if self.path == '/bridge':
                return self.reply(200, {'format': 'exp7-bridge/1', 'composer': COMPOSER})
            if self.path == '/drafts' or self.path == '/apps':
                where = folder if self.path == '/drafts' else os.path.join(folder, 'apps')
                names = sorted(n for n in os.listdir(where) if n.endswith('.json') and ID.match(n[:-5]) and os.path.isfile(os.path.join(where, n)))
                out = []
                for n in names[:MAX_DRAFTS]:
                    with open(os.path.join(where, n), 'rb') as f:
                        out.append({'id': n[:-5], 'sha': hashlib.sha256(f.read()).hexdigest()})
                return self.reply(200, {'drafts': out, 'left': len(names) - len(out)})
            if self.path.startswith('/art/'):
                return self.art()
            got = self.draft_path()
            if got is None:
                return
            if not os.path.isfile(got[1]):
                return self.reply(404, {'error': 'no such draft'})
            if os.path.getsize(got[1]) > MAX_FILE:
                return self.reply(413, {'error': 'over 1 MiB'})
            with open(got[1], 'rb') as f:
                return self.reply(200, f.read())

        def do_PUT(self):
            if not self.allowed():
                return
            got = self.draft_path()
            if got is None:
                return
            size = self.headers.get('Content-Length')
            if size is None or not size.isdigit() or int(size) > MAX_FILE:
                # read what was sent (up to 4 MiB) so the browser hears the answer, not a dropped connection
                left = min(int(size), 4 * MAX_FILE) if size is not None and size.isdigit() else 0
                while left > 0:
                    got_now = self.rfile.read(min(left, 65536))
                    if not got_now:
                        break
                    left -= len(got_now)
                self.close_connection = True
                return self.reply(413, {'error': 'a draft is at most 1 MiB, with its length given'})
            data = self.rfile.read(int(size))
            try:
                value = json.loads(data.decode('utf-8'))
            except ValueError:
                return self.reply(400, {'error': 'not JSON'})
            want = 'exp7-view-draft/6' if got[2] == 'drafts' else 'exp7-app-draft/5'
            if not isinstance(value, dict) or value.get('format') != want or value.get('id') != got[0]:
                return self.reply(400, {'error': 'not an ' + want + ' for ' + got[0]})
            if len([n for n in os.listdir(got[3]) if n.endswith('.json')]) >= MAX_DRAFTS and not os.path.exists(got[1]):
                return self.reply(413, {'error': 'the folder already holds 64 drafts'})
            tmp = got[1] + '.tmp'
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, got[1])
            return self.reply(200, {'sha': hashlib.sha256(data).hexdigest()})

        def do_DELETE(self):
            # DELETE /drafts/ID: the person removed the view, so its draft goes (its art folder stays, for the agent to tidy);
            # DELETE /apps/ID: the person deleted the app (composer 9), so its draft goes
            if not self.allowed():
                return
            got = self.draft_path()
            if got is None:
                return
            if not os.path.isfile(got[1]):
                return self.reply(404, {'error': 'no such draft'})
            os.remove(got[1])
            return self.reply(200, {'deleted': got[0]})

    return Bridge


def read_json(path):
    """A draft file as JSON, or None when it can't be read or is not JSON (that file is left out, the rest carry on)."""
    try:
        if os.path.getsize(path) > MAX_FILE:
            return None
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def waiting(folder):
    """The work the drafts leave the agent, each { key, ... }: a view run whose first stage not approved has nothing
    written (next) or a change asked for it (asked), and an app run the same way through its stages, then with no
    result (result) or an ask above its result's round (asked)."""
    out = []
    names = sorted(n for n in os.listdir(folder) if n.endswith('.json'))[:MAX_DRAFTS]
    for name in names:
        v = read_json(os.path.join(folder, name))
        if not isinstance(v, dict) or v.get('format') != 'exp7-view-draft/6' or not isinstance(v.get('layers'), list):
            continue
        for l in v['layers']:
            r = l.get('run') if isinstance(l, dict) else None
            if not isinstance(r, dict) or not isinstance(r.get('stages'), list) or not isinstance(r.get('approved'), list):
                continue
            k = next((i for i, a in enumerate(r['approved']) if a is None), None)
            if k is None or k >= len(r['stages']):
                continue
            q = r.get('asked')
            if isinstance(q, dict) and q.get('stage') == k and isinstance(q.get('text'), str):
                out.append({'key': '|'.join(['view', str(v.get('id')), str(l.get('id')), str(r.get('id')), str(k), 'asked', q['text']]),
                            'view': v.get('id'), 'layer': l.get('id'), 'run': r.get('id'), 'stage': k + 1, 'why': 'asked', 'text': q['text']})
            elif r['stages'][k] is None:
                out.append({'key': '|'.join(['view', str(v.get('id')), str(l.get('id')), str(r.get('id')), str(k), 'next']),
                            'view': v.get('id'), 'layer': l.get('id'), 'run': r.get('id'), 'stage': k + 1, 'why': 'next'})
    apps = os.path.join(folder, 'apps')
    for name in (sorted(n for n in os.listdir(apps) if n.endswith('.json'))[:MAX_DRAFTS] if os.path.isdir(apps) else []):
        v = read_json(os.path.join(apps, name))
        r = v.get('run') if isinstance(v, dict) and v.get('format') == 'exp7-app-draft/5' else None
        if not isinstance(r, dict) or not isinstance(r.get('stages'), list) or not isinstance(r.get('approved'), list):
            continue
        res, q = r.get('result'), r.get('asked')
        k = next((i for i, a in enumerate(r['approved']) if a is None), None)
        if k is not None and k < len(r['stages']):   # the app's stages come first (composer 12)
            if isinstance(q, dict) and q.get('stage') == k and isinstance(q.get('text'), str):
                out.append({'key': '|'.join(['app', str(v.get('id')), str(r.get('id')), str(k), 'asked', q['text']]),
                            'app': v.get('id'), 'run': r.get('id'), 'stage': k + 1, 'why': 'asked', 'text': q['text']})
            elif r['stages'][k] is None:
                out.append({'key': '|'.join(['app', str(v.get('id')), str(r.get('id')), str(k), 'next']),
                            'app': v.get('id'), 'run': r.get('id'), 'stage': k + 1, 'why': 'next'})
            continue
        got = res.get('round') if isinstance(res, dict) and isinstance(res.get('round'), int) else None
        if isinstance(q, dict) and isinstance(q.get('round'), int) and (got is None or got < q['round']):
            out.append({'key': '|'.join(['app', str(v.get('id')), str(r.get('id')), 'asked', str(q['round'])]),
                        'app': v.get('id'), 'run': r.get('id'), 'why': 'asked', 'round': q['round'], 'text': q.get('text')})
        elif res is None:
            out.append({'key': '|'.join(['app', str(v.get('id')), str(r.get('id')), 'result']), 'app': v.get('id'), 'run': r.get('id'), 'why': 'result'})
    return out


def watch(folder, wait):
    """--watch: wait for work the drafts leave the agent that it has not been told of, at most wait seconds."""
    if not os.path.isdir(folder):
        stop(folder + ' is not a drafts folder')
    seen_path = os.path.join(folder, '.exp7-watch-seen.json')
    seen = read_json(seen_path)
    seen = set(x for x in seen if isinstance(x, str)) if isinstance(seen, list) else set()
    end = time.monotonic() + wait
    while True:
        now = waiting(folder)
        keys = set(x['key'] for x in now)
        seen &= keys                                  # what no longer waits is forgotten, so it is told again if it comes back
        new = [x for x in now if x['key'] not in seen]
        if new or time.monotonic() >= end:
            seen |= set(x['key'] for x in new)
            tmp = seen_path + '.tmp'
            with open(tmp, 'w', encoding='utf-8') as f:
                json.dump(sorted(seen)[:256], f)
            os.replace(tmp, seen_path)
            print(json.dumps({'waiting': [{k: x[k] for k in x if k != 'key'} for x in new]}), flush=True)
            if not new:
                print('nothing new waits on you in %d seconds' % wait, file=sys.stderr)
            sys.exit(0 if new else 3)
        time.sleep(1)


def main():
    p = argparse.ArgumentParser(description='Exp7 bridge for composer %d' % COMPOSER)
    p.add_argument('--dir', default=os.path.join(os.path.expanduser('~'), 'Exp7', 'drafts'))
    p.add_argument('--watch', action='store_true')
    p.add_argument('--wait', type=int, default=540)
    a = p.parse_args()
    folder = os.path.abspath(a.dir)
    if a.watch:
        if not 1 <= a.wait <= 3600:
            stop('--wait is 1 to 3600 seconds')
        return watch(folder, a.wait)
    os.makedirs(os.path.join(folder, 'apps'), exist_ok=True)
    code = bridge_code(folder)
    try:
        server = HTTPServer(('127.0.0.1', PORT), handler(folder, code))
    except OSError as e:
        stop('port %d on 127.0.0.1 is not free (%s); is a bridge already running?' % (PORT, e.strerror))
    print('Exp7 bridge for composer %d' % COMPOSER)
    print('Drafts: ' + folder)
    print('App drafts: ' + os.path.join(folder, 'apps'))
    print('Art: ' + os.path.join(folder, 'art', 'VIEW', 'LAYER', 'RUN'))
    print('Bridge code: ' + code)
    print('Listening on http://127.0.0.1:%d (stop with Ctrl-C)' % PORT, flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
