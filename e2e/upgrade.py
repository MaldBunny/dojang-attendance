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
def back(): sh('input keyevent 4'); time.sleep(1)
def start(w): sh(f'am start -n {PKG}/.MainActivity'); time.sleep(w)

tap_xy = lambda x, y: (sh(f'input tap {x} {y}'), time.sleep(1.5))
ver = lambda: sh(f'dumpsys package {PKG} | grep versionName').strip()
print('BEFORE', ver()); sh(f'appops set {PKG} REQUEST_INSTALL_PACKAGES allow')
start(8); tap('Students'); tap('Add student'); shot('form')
b = [b for t, b in nodes() if t.startswith('Name')][-1]; tap_xy(500, b[3] + 70); sh("input text 'Test%sKid'"); time.sleep(1); back(); tap('Credits'); shot('filled'); tap('Save student') or tap_xy(540, 2160); time.sleep(2); shot('student')
tap('Settings'); 
for k in range(12):
    tap('Check update', wait=6)
    if any(t == 'Update' for t, _ in nodes()): break
    print('limit?', k); time.sleep(20)
shot('found'); tap('Update', wait=15); shot('android-asks')
ns = [(t, b) for t, b in nodes() if t.lower() in ('update', 'install')]; print([t for t, _ in ns]); b = ns[-1][1]; tap_xy((b[0]+b[2])//2, (b[1]+b[3])//2); time.sleep(20); shot('installed')
print('AFTER', ver()); start(8); tap('Students'); shot('student-kept'); print('KEPT', any('Test Kid' in t for t, _ in nodes())); tap('Settings'); shot('version'); print([t for t, _ in nodes() if 'Version' in t])
tap('Check update', wait=6); shot('latest')
