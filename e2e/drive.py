"""Uses the app on a virtual phone like a person would, and keeps a picture of every step. Demo data only."""
import re, subprocess, sys, time, os
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
PKG = 'com.dojang.attendance'
def adb(*a, t=60):
    return subprocess.run(['adb', *a], capture_output=True, timeout=t)
def sh(c, t=60): return adb('shell', c, t=t).stdout.decode(errors='replace')
n = [0]
def shot(name):
    n[0] += 1
    open(f'{OUT}/{n[0]:02d}-{name}.png', 'wb').write(adb('exec-out', 'screencap', '-p').stdout)
def nodes():
    x = ''
    for _ in range(4):
        sh('uiautomator dump /sdcard/u.xml'); x = sh('cat /sdcard/u.xml')
        if '<node' in x: break
        time.sleep(1)
    r = []
    for m in re.finditer(r'<node [^>]*>', x):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', m[0])); b = list(map(int, re.findall(r'\d+', a.get('bounds', ''))))
        if len(b) == 4 and b[2] > b[0] and b[3] > b[1]: r.append((a.get('text') or a.get('content-desc') or '', b))
    return r
def tap(text, last=False, wait=1.2):
    for _ in range(3):
        ns = nodes()
        f = [b for t, b in ns if t.strip() == text] or [b for t, b in ns if text in t]
        if f:
            b = f[-1 if last else 0]; sh(f'input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); time.sleep(wait); print('tap', text); return True
        time.sleep(1)
    print('NOT FOUND', text, [t for t, _ in nodes() if t][:40]); return False
def edits():
    for _ in range(4):
        r = edits_()
        if r: return r
        time.sleep(2)
    return r
def edits_():
    x = sh('uiautomator dump /sdcard/u.xml') and sh('cat /sdcard/u.xml')
    return [list(map(int, re.findall(r'\d+', re.search(r'bounds="([^"]*)"', m[0])[1]))) for m in re.finditer(r'<node [^>]*class="android.widget.EditText"[^>]*>', x)]
def poke(b): sh(f'input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); time.sleep(1.5)
def swipe(text, dx=0, dy=0, ms=500):
    f = [b for t, b in nodes() if text in t]
    if not f: print('NOT FOUND', text, [t for t, _ in nodes() if t][:40]); return
    b = f[0]; x, y = (b[0]+b[2])//2, (b[1]+b[3])//2; sh(f'input swipe {x} {y} {x+dx} {y+dy} {ms}'); time.sleep(1.5); print('swipe', text)
def back(): sh('input keyevent 4'); time.sleep(1)
def start(w): sh(f'am start -n {PKG}/.MainActivity'); time.sleep(w)
print('Android', sh('getprop ro.build.version.release').strip(), sh('dumpsys package com.google.android.webview | grep versionName | head -1').strip())
adb('logcat', '-c')
def texts(): return [t for t, _ in nodes() if t]
def has(w, what):
    for _ in range(3):
        if any(w in t for t in texts()): print('PASS', what); return
        time.sleep(1)
    print('FAIL', what, texts()[:30])
def hasnt(w, what): print('FAIL' if any(w in t for t in texts()) else 'PASS', what)
def pdfs():
    for f in sh(f'run-as {PKG} ls cache/reports').split():
        open(f'{OUT}/{f}', 'wb').write(adb('exec-out', 'run-as', PKG, 'cat', 'cache/reports/' + f).stdout); print('PDF', f, os.path.getsize(f'{OUT}/{f}'))
def load(f):
    sh(f'am force-stop {PKG}'); adb('push', f, '/data/local/tmp/s.json'); sh(f'run-as {PKG} cp /data/local/tmp/s.json files/data.json'); start(9)
start(10)
for k in range(5):
    if any(t.strip() == 'Allow' for t, _ in nodes()): tap('Allow'); break
    time.sleep(1)
# the file of the app he has now, opened by the new app
shot('today-old-data'); tap('Members', wait=2); shot('members'); has('Nur Aisyah', 'old data opens'); tap('Nur Aisyah'); shot('student'); tap('Send report'); tap('Last 3 months'); tap('Preview report', wait=5); shot('student-pdf'); back(); back(); back()
# a coach by hand, with IC
tap('Add member'); tap('Coach', last=True); shot('coach-form'); e = edits(); print('fields', len(e)); poke(e[0]); sh('input text Grace'); time.sleep(1); back(); poke(edits()[2]); sh('input text 900412005678'); time.sleep(1); back(); shot('coach-filled'); tap('Save coach', wait=2); has('Grace', 'coach added'); tap('Grace'); shot('coach-new'); has('900412••••••', 'IC hidden'); hasnt('Payments ', 'no money on a coach'); back()
f = sh(f'run-as {PKG} cat files/data.json'); print('PASS' if len(f) > 1000 and '900412005678' not in f else 'FAIL', 'IC locked in the phone file')
# names with symbols, typed on the phone's keyboard
tap('Add member'); e = edits()
for q, t in (("Bala%sa/l%sKumar", "Bala a/l Kumar"), ("ONeil-Tan%s\\(B\\)", "ONeil-Tan (B)"), ("Siti_Nur,%sAin.", "Siti_Nur, Ain."), ("Ali%s\\[New\\]%s\\#%\\*\\!\\~", "Ali [New] #%*!~"), ("Ben%s\\[x\\]", "Ben [x]"), ("Ben%sx%sy", "Ben x y")):
    poke(edits()[0]); sh('input keyevent 123'); [sh('input keyevent ' + ' '.join(['67'] * 30)) for _ in range(1)]; sh('input text ' + q); time.sleep(1)
    got = [x for x, b in nodes() if b[1] < edits()[0][3] and b[3] > edits()[0][1]]; print('TYPED', repr(t), got)
shot('symbols'); back(); back()
# stock by hand
tap('Stock', wait=2); tap('Add item'); e = edits(); poke(e[0]); sh('input text Belt'); time.sleep(1); back(); poke(edits()[-1]); sh('input text 7'); time.sleep(1); back(); shot('item'); tap('Save item', wait=2); has('Belt', 'stock item added'); shot('stock')
sh(f'am force-stop {PKG}'); start(7); tap('Stock', wait=2); has('Belt', 'stock there after a restart')
# coaches and reports
load('e2e/coach-state.json'); tap('Choose date'); shot('calendar')
if 'December 2026' not in texts(): tap('Previous month')
tap('24 December', wait=2); shot('coaches'); has('Farid Hassan', 'coaches on Today'); tap('Unassign Farid Hassan'); shot('unassign'); has('Unassign this coach?', 'asks first'); tap('Keep'); tap('Assign coach'); shot('coach-drawer'); back()
tap('Members', wait=2); shot('members-coach'); tap('Farid Hassan'); shot('coach'); has('Classes', 'coach profile'); tap('Requests'); shot('coach-requests'); has('Completed', 'coach request'); tap('Add request'); shot('request'); back(); tap('Send report'); tap('Last 3 months'); shot('coach-report'); tap('Preview report', wait=5); shot('coach-pdf'); tap('Share', last=True, wait=5); shot('share'); back(); back(); back(); back()
tap('Stock', wait=2); shot('stock-2'); tap('Uniform', last=True); shot('stock-item'); has('Farid Hassan', 'history has the coach'); back()
tap('Settings', wait=2); shot('settings'); tap('Taman Desa Hall'); shot('class'); tap('Add students to this class'); shot('class-drawer'); hasnt('Farid Hassan', 'no coach in the class drawer'); back(); back()
tap('Payments', wait=2); tap('Venue report', wait=2); shot('venue'); back()
pdfs()
log = adb('logcat', '-d').stdout.decode(errors='replace')
open(f'{OUT}/log.txt', 'w').write('\n'.join(l for l in log.splitlines() if re.search(r'chromium.*(CONSOLE|ERROR)|AndroidRuntime|FATAL|dojang', l))[-60000:])
print('CRASH' if re.search(r'Process: com.dojang', log) else 'no crash')
