#!/usr/bin/env python3
"""Local server for Shirt Studio (no caching, so edits always show). Usage: python3 serve.py [port]

Also a small bridge to the local WhatsApp service (~/whatsapp-mcp, 127.0.0.1:47321) so the app
can send the print files to the graphic designer. The WhatsApp token stays here, never in the page.
"""
import http.server, os, sys, webbrowser, threading, json, re, time, base64, subprocess, urllib.request, urllib.parse

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5181
ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)
WA_URL = 'http://127.0.0.1:47321'
WA_TOKEN_FILE = os.path.expanduser('~/whatsapp-mcp/data/token')
OUTBOX = os.path.join(ROOT, 'outbox')
MAX_UPLOAD = 100 * 1024 * 1024
TPL_DIR = os.path.join(ROOT, 'templates')


def bump_version():
    with open(os.path.join(ROOT, 'version.json'), 'w') as f:
        json.dump({'version': time.strftime('%Y%m%d-%H%M%S')}, f)


def read_index():
    try:
        return json.load(open(os.path.join(TPL_DIR, 'index.json')))
    except (OSError, ValueError):
        return {'templates': []}


def write_index(ix):
    os.makedirs(TPL_DIR, exist_ok=True)
    with open(os.path.join(TPL_DIR, 'index.json'), 'w') as f:
        json.dump(ix, f, ensure_ascii=False, indent=1)


def git(*args):
    r = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True, timeout=120)
    return r.returncode, (r.stdout + r.stderr).strip()


def wa(path, body=None, timeout=120):
    try:
        token = open(WA_TOKEN_FILE).read().strip()
    except OSError:
        return 503, {'error': 'שירות הוואטסאפ לא מותקן במחשב הזה'}
    req = urllib.request.Request(WA_URL + path, method='POST' if body is not None else 'GET',
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={'x-token': token, 'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, json.loads(r.read() or b'{}')
    except urllib.error.HTTPError as e:
        try: return e.code, json.loads(e.read() or b'{}')
        except Exception: return e.code, {'error': str(e)}
    except Exception:
        return 503, {'error': 'שירות הוואטסאפ לא פועל (pm2 restart whatsapp)'}


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass

    # only our own page may use the API: custom header (forces a CORS preflight we never answer) + same origin
    def api_allowed(self):
        if self.headers.get('X-Studio') != '1':
            return False
        origin = self.headers.get('Origin')
        return origin is None or origin in (f'http://localhost:{PORT}', f'http://127.0.0.1:{PORT}')

    def json(self, code, obj):
        data = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not self.path.startswith('/api/'):
            return super().do_GET()
        if not self.api_allowed():
            return self.json(403, {'error': 'forbidden'})
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        if u.path == '/api/studio/info':
            return self.json(200, {'owner': True})
        if u.path == '/api/wa/status':
            code, st = wa('/status', timeout=5)
            if code != 200:
                return self.json(200, {'connected': False, 'error': st.get('error')})
            return self.json(200, {'connected': bool(st.get('connected')), 'needsQr': bool(st.get('needsQr'))})
        if u.path == '/api/wa/contacts':
            term = q.get('q', [''])[0]
            code, res = wa('/contacts?' + urllib.parse.urlencode({'q': term, 'limit': 12}), timeout=10)
            return self.json(code, res)
        return self.json(404, {'error': 'not found'})

    def do_POST(self):
        if not self.path.startswith('/api/'):
            return self.json(404, {'error': 'not found'})
        if not self.api_allowed():
            return self.json(403, {'error': 'forbidden'})
        u = urllib.parse.urlparse(self.path)
        q = urllib.parse.parse_qs(u.query)
        if u.path == '/api/wa/send-file':
            to = q.get('to', [''])[0]
            name = os.path.basename(q.get('name', ['file.pdf'])[0])
            name = re.sub(r'[\\/:*?"<>|\x00-\x1f]', '', name) or 'file.pdf'
            if not re.search(r'\.(pdf|zip|png|jpe?g)$', name, re.I):
                return self.json(400, {'error': 'סוג קובץ לא נתמך'})
            n = int(self.headers.get('Content-Length') or 0)
            if not to or n <= 0:
                return self.json(400, {'error': 'חסר נמען או קובץ'})
            if n > MAX_UPLOAD:
                return self.json(400, {'error': 'הקובץ גדול מ-100MB – וואטסאפ לא יקבל אותו'})
            os.makedirs(OUTBOX, exist_ok=True)
            path = os.path.join(OUTBOX, time.strftime('%Y%m%d-%H%M%S_') + name)
            left = n
            with open(path, 'wb') as f:
                while left > 0:
                    chunk = self.rfile.read(min(left, 1 << 20))
                    if not chunk: break
                    f.write(chunk); left -= len(chunk)
            body = {'to': to, 'path': path}
            cap = q.get('caption', [''])[0]
            if cap: body['caption'] = cap
            code, res = wa('/send-file', body, timeout=300)
            return self.json(code, res)
        if u.path == '/api/studio/publish':
            n = int(self.headers.get('Content-Length') or 0)
            if n <= 0 or n > 60 * 1024 * 1024:
                return self.json(400, {'error': 'תבנית גדולה מדי'})
            data = json.loads(self.rfile.read(n))
            ix = read_index()
            if data.get('remove'):
                tid = re.sub(r'[^\w-]', '', str(data['remove']))
                ix['templates'] = [t for t in ix['templates'] if t['id'] != tid]
                for ext in ('json', 'png'):
                    try: os.remove(os.path.join(TPL_DIR, f'{tid}.{ext}'))
                    except OSError: pass
                write_index(ix); bump_version()
                return self.json(200, {'ok': True})
            tid = re.sub(r'[^\w-]', '', str(data.get('id') or '')) or time.strftime('t%Y%m%d%H%M%S')
            os.makedirs(TPL_DIR, exist_ok=True)
            with open(os.path.join(TPL_DIR, f'{tid}.json'), 'w') as f:
                json.dump({'name': data.get('name'), 'doc': data['doc'], 'assets': data.get('assets', {})}, f, ensure_ascii=False)
            thumb = data.get('thumb') or ''
            if thumb.startswith('data:image/'):
                with open(os.path.join(TPL_DIR, f'{tid}.png'), 'wb') as f:
                    f.write(base64.b64decode(thumb.split(',', 1)[1]))
            entry = {'id': tid, 'name': data.get('name') or 'עיצוב', 'file': f'{tid}.json', 'thumb': f'{tid}.png'}
            ix['templates'] = [t for t in ix['templates'] if t['id'] != tid] + [entry]
            write_index(ix); bump_version()
            return self.json(200, {'ok': True, 'id': tid})
        if u.path == '/api/studio/deploy':
            code, out = git('rev-parse', '--is-inside-work-tree')
            if code != 0:
                return self.json(400, {'error': 'הפרויקט עוד לא מחובר לאתר (אין git)'})
            code, remotes = git('remote')
            if not remotes.strip():
                return self.json(400, {'error': 'האתר עוד לא מחובר לאינטרנט (אין remote). צריך לחבר פעם אחת.'})
            bump_version()
            git('add', '-A')
            code, out = git('commit', '-m', 'עדכון סטודיו ' + time.strftime('%d/%m/%Y %H:%M'))
            if code != 0 and 'nothing to commit' not in out:
                return self.json(500, {'error': out[-400:]})
            code, out = git('push')
            if code != 0:
                return self.json(500, {'error': 'push נכשל: ' + out[-300:]})
            return self.json(200, {'ok': True, 'message': '🚀 העדכון עלה! הגננות יראו אותו תוך 1–3 דקות (יופיע להן "יש עדכון חדש").'})
        if u.path == '/api/wa/send':
            n = int(self.headers.get('Content-Length') or 0)
            data = json.loads(self.rfile.read(n) or b'{}') if 0 < n < 100000 else {}
            if not data.get('to') or not data.get('text'):
                return self.json(400, {'error': 'חסר נמען או טקסט'})
            code, res = wa('/send', {'to': data['to'], 'text': data['text']}, timeout=60)
            return self.json(code, res)
        return self.json(404, {'error': 'not found'})


if __name__ == '__main__':
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    url = f'http://localhost:{PORT}/'
    print(f'סטודיו חולצות פועל: {url}  (Ctrl+C לעצירה)')
    if '--no-open' not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    srv.serve_forever()
