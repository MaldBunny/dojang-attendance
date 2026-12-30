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
sh(f'am start -n {PKG}/.MainActivity')
for k in range(9): shot('opening')
time.sleep(5)
new = int(sh('getprop ro.build.version.sdk').strip()) >= 33
for k in range(8 if new else 0):
    if any(t.strip() == 'Allow' for t, _ in nodes()): shot('ask-notify'); tap('Allow'); print('PASS asks to allow notifications'); break
    time.sleep(2)
shot('today')
print('TODAY', [t for t, _ in nodes() if t][:14])
if new:  # the first half passed already; start at Settings on a fresh phone
    exec(compile('tap(' + chr(39) + 'Settings' + open(__file__).read().split('#TAIL' + chr(10))[1].split('Settings', 1)[1], 'tail', 'exec')); sys.exit()
tap('Students'); shot('students'); tap('Nur Aisyah'); shot('profile'); tap('Send report'); shot('report')
tap('Last 3 months'); tap('Preview report', wait=4); shot('preview')
tap('Share', last=True, wait=4); shot('sharesheet'); back(); shot('after-share'); back(); back()
tap('Call', wait=4); shot('dialer'); start(2)
tap('Record payment'); shot('pay')
e = edits(); print('fields', len(e))
poke(e[-2]); sh('input text 0'); time.sleep(1); shot('amount-keys'); back(); poke(edits()[-1]); sh('input text 2'); time.sleep(1); shot('credit-keys'); back(); shot('pay-filled')
tap('Save payment'); shot('confirm-pay'); tap('Save', last=True, wait=2); shot('after-pay'); print('PROFILE', [t for t, _ in nodes() if t][:9])
tap('Adjust credits'); [tap('Remove one credit', wait=0.6) for _ in range(5)]; shot('adjust'); tap('Cancel', last=True)
tap('Edit'); sh('input swipe 540 1500 540 500 400'); time.sleep(1.5); shot('edit-bottom'); print('slider at', [b for t, b in nodes() if 'Delete: slide' in t]); y = [b for t, b in nodes() if t.strip() == 'Save changes'][-1][1] - 143; sh(f'input swipe 122 {y} 1000 {y} 700'); time.sleep(1.5); shot('delete-ask'); tap('Keep'); shot('delete-kept'); back(); back()
# IC, TM and requests
import json
tap('Nur Aisyah')
def texts(): return [t for t, _ in nodes() if t]
def has(w, what): print('PASS' if any(w in t for t in texts()) else 'FAIL', what)
tap('Edit'); e = edits(); print('form fields', len(e)); poke(e[2]); sh('input text 140826001234'); time.sleep(1); shot('ic-keys'); back(); poke(edits()[3]); sh('input text tm-012345'); time.sleep(1); shot('tm-keys'); back(); shot('ic-filled')
tap('Save changes'); shot('ids'); has('140826••••••', 'last 6 hidden'); has('TM012345', 'TM saved')
tap('Show IC number'); shot('ic-shown'); has('140826001234', 'eye shows all'); tap('Copy IC number', wait=0.4); shot('copied'); tap('Copy TM number', wait=0.4); shot('tm-copied')
tap('Edit'); shot('edit-hidden'); has('140826••••••', 'edit opens hidden'); back(); has('140826••••••', 'hidden again')
tap('Add request'); shot('req'); tap('Uniform'); poke(edits()[-1]); sh('input text Size140'); time.sleep(1); shot('req-keys'); back(); 
if not any('Save' == t for t in texts()): print('drawer closed by back')
tap('Save', last=True); shot('req-saved'); has('Pending', 'request Pending')
tap('Size140'); shot('req-edit'); tap('Completed'); tap('Save', last=True); has('Completed', 'request Completed'); shot('req-done')
tap('Add request'); tap('Belt'); tap('Save', last=True); back(); tap('Request'); shot('req-filter'); has('Belt', 'Request filter'); tap('Request')
f = sh('run-as com.dojang.attendance cat files/data.json'); print('PASS' if len(f) > 1000 and '140826001234' not in f and '"ic":"IC1.' in f else 'FAIL', 'IC locked in the phone file')
sh(f'am force-stop {PKG}'); start(6); tap('Students'); tap('Nur Aisyah'); has('140826••••••', 'IC still there after a restart'); tap('Show IC number'); has('140826001234', 'opens after a restart'); back()
tap('Today'); tap('Filter by venue'); tap('Taman Desa Hall'); tap('Choose date'); tap('24 December'); shot('thursday'); k = [b for t, b in nodes() if 'Cancel class: slide' in t]; T = [b for t, b in nodes() if t.strip() == 'Payments'][-1]; y = (T[1] + T[3]) // 2 - int(71 * 2.75); print('cancel knob', k, 'aim', y); sh(f'input swipe 130 {y} 1000 {y} 250'); time.sleep(1.5); shot('cancel-ask'); has('Keep class', 'cancel slider asks'); tap('Cancel class', last=True); shot('cancelled'); has('Undo cancel class', 'class cancelled')
sh(f'input swipe 950 {y} 80 {y} 700'); time.sleep(1.5); tap('Undo', last=True); shot('undone'); has('Cancel class: slide', 'cancel undone')
tap('Add student to this class'); shot('drawer'); back()
#TAIL
tap('Settings'); tap('Taman Desa Hall'); shot('class'); tap('Start time'); shot('timepicker'); swipe('Hour', dy=-240, ms=900); shot('wheel'); tap('Done', last=True); shot('time-set'); back()
sh('input swipe 500 1400 500 400 300'); time.sleep(1); shot('settings')
tap('Check update', wait=6); shot('checked')
tap('Google Sheet'); 
b = [b for t, b in nodes() if t == 'Cancel'][-1]; sh(f'input tap 540 {b[1]-110}'); time.sleep(2); shot('keyboard')
sh("input text 'https://script.google.com/macros/s/AKfycbNotReal/exec#00000000000000000000000000000000'"); time.sleep(1); tap('Connect', last=True, wait=9); shot('wrongcode'); back(); back()
if not [1 for t, _ in nodes() if t == 'Settings']: start(2)
if os.environ.get('UPDATE'):
    sh(f'appops set {PKG} REQUEST_INSTALL_PACKAGES allow'); start(3); tap('Settings'); sh('input swipe 500 1400 500 400 300'); time.sleep(1); tap('Update', wait=3); shot('downloading'); time.sleep(20); shot('installer'); print('SCREEN', [t for t, _ in nodes() if t]); back()
sh(f'am force-stop {PKG}'); start(6); shot('reopened')
# a real notification through Firebase
def push(v): return subprocess.run([sys.executable, 'tools/notify.py', 'updates-test', v], capture_output=True, text=True).stdout.strip()
def shade(): return re.findall(r'(Tap to get version [0-9.]+)', sh('dumpsys notification --noredact'))
sh('input keyevent 3'); time.sleep(2); print(push('0.8.0')); got = False
for k in range(12):
    print(push('9.9.9')); time.sleep(12)
    if shade(): got = True; break
print('PASS' if got else 'FAIL', 'notification arrived with the app in the background', set(shade()))
sh('cmd statusbar expand-notifications'); time.sleep(3); shot('notification')
if got:
    tap('New update is ready', wait=6); shot('from-notification'); print('PASS' if any(t.startswith('Version') for t, _ in nodes()) else 'FAIL', 'tap opens Settings')
sh('input keyevent 3'); time.sleep(1); sh('am kill ' + PKG); time.sleep(3); print('running', bool(sh('pidof ' + PKG).strip()))
if got:
    push('9.9.8'); time.sleep(15); print('PASS' if 'Tap to get version 9.9.8' in shade() else 'FAIL', 'arrives with the app closed'); sh('cmd statusbar expand-notifications'); time.sleep(2); tap('New update is ready', wait=9); shot('cold-from-notification'); time.sleep(4); shot('cold-settled'); print('PASS' if any(t.startswith('Version') for t, _ in nodes()) else 'FAIL', 'tap opens Settings from closed')
log = adb('logcat', '-d').stdout.decode(errors='replace')
open(f'{OUT}/log.txt', 'w').write('\n'.join(l for l in log.splitlines() if re.search(r'chromium.*(CONSOLE|ERROR)|AndroidRuntime|FATAL|dojang', l))[-60000:])
print('CRASH' if re.search(r'Process: com.dojang', log) else 'no crash')
