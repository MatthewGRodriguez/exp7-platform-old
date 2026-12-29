#!/usr/bin/env python3
"""Put into launcher/exp7-launcher.html what it runs its screens with: the layout from the composer
(launcher/screens/launcher.exp7-app.json, whole) and the platform's code that runs a layout (the lean's layout-apps block, word
for word). Run it after either changes.   pack_launcher.py [--check]   --check writes nothing and fails when they differ."""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILE, SCREENS, LEAN = ROOT / 'launcher/exp7-launcher.html', ROOT / 'launcher/screens/launcher.exp7-app.json', ROOT / 'exp7-platform/exp7-platform-lean.html'


def one(pattern, text, new):
    out, n = re.subn(pattern, lambda m: m.group(1) + new + m.group(2), text, flags=re.S)
    if n != 1:
        sys.exit(f'{n} places for {pattern}, wanted 1')
    return out


old = FILE.read_text('utf-8')
block = re.search(r'<script data-exp7-shared="layout-apps">(.*?)</script>', LEAN.read_text('utf-8'), re.S)
if not block:
    sys.exit('no layout-apps block in the lean')
layout = json.dumps(json.loads(SCREENS.read_text('utf-8')), ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
new = one(r'(<script type="application/json" id="screens">)[^<]*(</script>)', old, layout)
new = one(r'(/\*exp7:layout-apps\*/\n).*?(/\*exp7:end\*/)', new, block.group(1).strip('\n') + '\n')
if '--check' in sys.argv:
    print('same' if new == old else 'the launcher is not packed from these: run tools/pack_launcher.py')
    sys.exit(new != old)
FILE.write_text(new, 'utf-8')
print(f'{FILE.relative_to(ROOT)}: {len(new.encode())} B')
