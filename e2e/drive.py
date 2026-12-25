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
print('Android', sh('getprop ro.build.version.release').strip(), sh('dumpsys package com.google.android.webview | grep versionName | head -1').strip())
adb('logcat', '-c')
sh(f'am start -n {PKG}/.MainActivity')
for k in range(9): shot('opening')
time.sleep(5); shot('today')
print('TODAY', [t for t, _ in nodes() if t][:14])
tap('Students'); shot('students'); tap('Nur Aisyah'); shot('profile'); tap('Send report'); shot('report')
tap('Last 3 months'); tap('Preview report', wait=4); shot('preview')
tap('Share', last=True, wait=4); shot('sharesheet'); back(); shot('after-share'); back(); back()
tap('Call', wait=4); shot('dialer'); start(2)
tap('Record payment'); shot('pay'); back(); back()
tap('Settings'); tap('Taman Desa Hall'); shot('class'); tap('Start time'); shot('timepicker'); back(); back()
sh('input swipe 500 1400 500 400 300'); time.sleep(1); shot('settings')
tap('Check update', wait=6); shot('checked')
tap('Google Sheet'); 
b = [b for t, b in nodes() if t == 'Cancel'][-1]; sh(f'input tap 540 {b[1]-110}'); time.sleep(2); shot('keyboard')
sh("input text 'https://script.google.com/macros/s/AKfycbNotReal/exec#00000000000000000000000000000000'"); time.sleep(1); tap('Connect', last=True, wait=9); shot('wrongcode'); back(); back()
if not [1 for t, _ in nodes() if t == 'Settings']: start(2)
if os.environ.get('UPDATE'):
    sh(f'appops set {PKG} REQUEST_INSTALL_PACKAGES allow'); start(3); tap('Settings'); sh('input swipe 500 1400 500 400 300'); time.sleep(1); tap('Update', wait=3); shot('downloading'); time.sleep(20); shot('installer'); print('SCREEN', [t for t, _ in nodes() if t]); back()
sh(f'am force-stop {PKG}'); start(6); shot('reopened')
log = adb('logcat', '-d').stdout.decode(errors='replace')
open(f'{OUT}/log.txt', 'w').write('\n'.join(l for l in log.splitlines() if re.search(r'chromium.*(CONSOLE|ERROR)|AndroidRuntime|FATAL|dojang', l))[-60000:])
print('CRASH' if 'FATAL EXCEPTION' in log else 'no crash')
