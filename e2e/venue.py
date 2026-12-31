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
def pdfs():
    for f in sh(f'run-as {PKG} ls cache/reports').split():
        open(f'{OUT}/{f}', 'wb').write(adb('exec-out', 'run-as', PKG, 'cat', 'cache/reports/' + f).stdout); print('PDF', f, os.path.getsize(f'{OUT}/{f}'))
start(12)
for k in range(6):
    if any(t.strip() == 'Allow' for t, _ in nodes()): tap('Allow'); break
    time.sleep(1)
tap('Payments', wait=2); shot('payments'); tap('Venue report', wait=2); shot('venue')
for v in ('Taman Desa Hall', 'Big Hall Kuala Lumpur'):
    tap('Choose venue'); shot('choose'); tap(v, last=True, wait=2); shot('picked'); tap('Share PDF', wait=6); shot('share'); back()
tap('Choose month'); shot('month'); tap('Nov', wait=2); tap('Share PDF', wait=6); shot('nov-share'); back(); back()
pdfs()
log = adb('logcat', '-d').stdout.decode(errors='replace')
print('CRASH' if re.search(r'Process: com.dojang', log) else 'no crash')
