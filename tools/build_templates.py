"""Turns the agreed design screens (design/*.dc.html) into templates.js.
Usage: python3 tools/build_templates.py <design folder>
Every replacement is checked, so a design change that breaks one stops the build."""
import json, re, sys, os
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', 'app/src/main/assets/www/templates.js')

def load(n):
    s = open(os.path.join(SRC, n + '.dc.html')).read()
    s = re.search(r'</helmet>(.*?)</x-dc>', s, re.S)[1]
    return s.replace('width: 390px; height: 844px', 'width: 100%; height: 100%').strip()

def rep(s, a, b, n=1):
    c = s.count(a)
    assert c == n, (c, n, a[:120])
    return s.replace(a, b)

def between(s, a, b, new=''):
    i = s.index(a); j = s.index(b, i)
    return s[:i] + new + s[j:]

T = {}
CLICK = 'onClick="{{%s}}" role="button" tabindex="0"'
def tabs(s):
    i = s.index('<nav aria-label="Main"')
    head, nav = s[:i], s[i:]
    for x in ('Main', 'Students', 'Payments', 'Stock', 'Settings'):
        nav = rep(nav, 'href="%s.dc.html"' % x, CLICK % ('nav.' + x))
    # the red bubble slides from tab to tab; phones that can't blur get a nearly solid bar
    nav, n = re.subn(r'transform: translateX\(\d+%\)"', 'transform: translateX({{nav.x}}%); transition: {{nav.move}}"', nav); assert n == 1
    nav = rep(nav, 'background: linear-gradient(180deg, rgba(255,255,255,0.62), rgba(255,255,255,0.34));', 'background: {{nav.glass}};')
    return head + nav

def fade(s):   # the long fade above the floating button: only while there is more to scroll to, and shorter when the keyboard is up
    s = rep(s, '<div ref="{{scrollBox}}" onScroll="{{onScroll}}"', '<div data-scroll="" onScroll="{{onScroll}}"')
    return rep(s, 'height: 200px; pointer-events: none', 'height: {{fadeH}}px; pointer-events: none')

# ---------- Today
s = tabs(load('Main'))
s = rep(s, '<a href="Student.dc.html"', '<a ' + CLICK % 's.open')
s = rep(s, '<div style="position: absolute; left: 20px; right: 20px; bottom: 92px; border-radius: 28px; box-shadow: 0 8px 22px rgba(27,42,74,0.16)">',
        '<sc-if value="{{empty}}"><div style="padding: 40px 12px; text-align: center; font-size: 14px; color: #5A6478">{{emptyText}}</div></sc-if>\n</div>\n<sc-if value="{{hasClass}}"><div style="position: absolute; left: 20px; right: 20px; bottom: 92px; border-radius: 28px; box-shadow: 0 8px 22px rgba(27,42,74,0.16)">')
i = s.index('<sc-if value="{{canAdd}}"'); j = s.index('</sc-if>', i) + 9; ADD = s[i:j]; s = s[:i] + s[j:]
s = rep(s, '</sc-for>\n</div>\n<sc-if value="{{empty}}">', '</sc-for>\n<sc-if value="{{empty}}">')
s = rep(s, '{{emptyText}}</div></sc-if>\n', '{{emptyText}}</div></sc-if>\n' + ADD)
s = rep(s, '<div data-fade', '</sc-if>\n<div data-fade')
s = rep(s, '<button onClick="{{toggleVenue}}"', '<sc-if value="{{hasVenues}}"><button onClick="{{toggleVenue}}"')
s = rep(s, '<path d="M6 9l6 6 6-6"></path></svg></button>\n</div>\n<div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px">\n<button onClick="{{toggleCal}}"', '<path d="M6 9l6 6 6-6"></path></svg></button></sc-if>\n</div>\n<div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px">\n<button onClick="{{toggleCal}}"')
s = rep(s, 'right: 20px; width: 240px;', 'right: 20px; width: 240px; max-height: 70%; overflow-y: auto; box-sizing: border-box;')
s = rep(s, '<span style="font-size: 13px; color: #5A6478">{{timeLabel}}</span>', '<sc-if value="{{timeLabel}}"><span style="font-size: 13px; color: #5A6478">{{timeLabel}}</span></sc-if>')
s = rep(s, 'max-height: 640px', 'height: 76%')
T['Main'] = s
i = s.index('<div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px">\n<button onClick="{{prevMonth}}"')
j = s.index('<div style="margin-top: 10px; display: flex; align-items: center; justify-content: space-between">')
CAL = s[i:j]
i = s.index('<sc-if value="{{confirmOpen}}"'); CONFIRM = s[i:s.index('</sc-if>\n<sc-if value="{{pickerOpen}}"', i)]

# ---------- Members
s = tabs(load('Students'))
s = rep(s, 'href="AddStudent.dc.html"', CLICK % 'add')
s = rep(s, '<a href="{{s.href}}"', '<a ' + CLICK % 's.open')
s = rep(s, 'No members match "{{query}}".', '{{emptyText}}')
T['Students'] = s

# ---------- Add / edit student
# slide to delete: turns from grey to dark as it slides (whiteboard.py reads this line too)
DELETE_SLIDER = '<div style="flex: none; position: relative; height: 56px; border-radius: 28px; background: #E2E5EC; border: 1px solid #D5D9E2; box-sizing: border-box; overflow: hidden; user-select: none; touch-action: none"><div aria-hidden="true" style="position: absolute; left: 0; top: 0; bottom: 0; width: {{delW}}px; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 600; pointer-events: none; color: #5A6478">Delete</div><div aria-hidden="true" style="position: absolute; left: 0; top: 0; bottom: 0; width: {{delFill}}px; background: {{delColor}}; border-radius: 28px; overflow: hidden; transition: {{delFillMove}}"><div style="position: absolute; left: 0; top: 0; bottom: 0; width: {{delW}}px; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 600; pointer-events: none; color: #FFFFFF">Delete</div></div><div role="slider" tabindex="0" aria-label="Delete: slide right" aria-valuemin="0" aria-valuemax="100" aria-valuenow="{{delPct}}" onPointerDown="{{delDown}}" onPointerMove="{{delMove}}" onPointerUp="{{delUp}}" onPointerCancel="{{delCancel}}" onKeyDown="{{delKey}}" style="position: absolute; top: 3px; left: {{delX}}px; width: 48px; height: 48px; border-radius: 24px; background: {{delColor}}; box-shadow: 0 2px 6px rgba(27,42,74,0.25); display: flex; align-items: center; justify-content: center; cursor: grab; transition: {{delKnobMove}}"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"></path></svg></div></div>'
s = fade(load('AddStudent'))
s = rep(s, '<a href="{{backHref}}" aria-label="Go back"', '<a %s aria-label="Go back"' % (CLICK % 'back'))
s = rep(s, '<a href="{{backHref}}" style="height: 52px', '<a %s style="height: 52px' % (CLICK % 'save'))
s = rep(s, '</section>\n</div>\n\n<div data-fade',
        '</section>\n<sc-if value="{{canDelete}}">' + DELETE_SLIDER + '</sc-if>\n</div>\n\n<div data-fade')
s = rep(s, 'pattern="[0-9]*" maxLength="12"', 'pattern="[0-9]*"')  # a pasted IC with dashes must not be cut either
s = rep(s, 'pattern="[0-9]*" maxLength="10"', 'pattern="[0-9]*"')  # a pasted +60 number must not be cut; the app limits it to 10 digits itself
T['AddStudent'] = s

# ---------- Student profile
s = load('Student')
s = rep(s, 'href="Students.dc.html"', CLICK % 'back')
s = rep(s, 'href="{{reportHref}}"', CLICK % 'report')
s = rep(s, 'href="{{editHref}}"', CLICK % 'edit')
s = rep(s, 'href="AddPayment.dc.html"', CLICK % 'pay')
s = rep(s, 'href="AddPaymentMonthly.dc.html"', CLICK % 'pay')
s = rep(s, 'href="tel:+60123456789" aria-label="Call +60 12-345 6789"', CLICK % 'call' + ' aria-label="Call {{phoneText}}"')
s = rep(s, '<button style="height: 44px; padding: 0 16px; border-radius: 12px; border: 1px solid #D5D9E2; background: #FFFFFF; color: #1B2A4A; font-size: 14px; font-weight: 600; flex: none">Add number', '<button onClick="{{edit}}" style="height: 44px; padding: 0 16px; border-radius: 12px; border: 1px solid #D5D9E2; background: #FFFFFF; color: #1B2A4A; font-size: 14px; font-weight: 600; flex: none">Add number')
SW1 = '<div style="flex: none; position: relative; border-radius: %s; background: {{%s.swipeBg}}; overflow: hidden"><span aria-hidden="true" style="position: absolute; right: 18px; top: 0; bottom: 0; display: flex; align-items: center"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="{{%s.swipeFg}}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"></path></svg></span>'
EV = 'onPointerDown="{{%s.down}}" onPointerMove="{{%s.move}}" onPointerUp="{{%s.up}}" onPointerCancel="{{%s.cancel}}" '
a = '<div style="flex: none; height: 52px; box-sizing: border-box; background: #FFFFFF;'
s = rep(s, a, SW1 % ('12px', 'i', 'i') + '<div ' + EV % (('i',) * 4) + 'style="position: relative; touch-action: pan-y; transform: translateX({{i.x}}px); transition: {{i.trans}}; height: 52px; box-sizing: border-box; background: #FFFFFF;')
s = rep(s, '{{i.right}}</span>\n</div>\n</sc-for>', '{{i.right}}</span>\n</div></div>\n</sc-for>')
s = rep(s, '</sc-for>\n<sc-if value="{{isReq}}"', '</sc-for>\n<sc-if value="{{noItems}}"><div style="padding: 28px 12px; text-align: center; font-size: 14px; color: #5A6478">{{noItemsText}}</div></sc-if>\n<sc-if value="{{isReq}}"')
s = rep(s, 'padding: 40px 0; text-align: center; font-size: 14px; color: #5A6478">No requests yet', 'padding: 28px 12px; text-align: center; font-size: 14px; color: #5A6478">No requests yet')
T['Student'] = s

# ---------- Record payment
s = fade(load('AddPayment'))
s = rep(s, '<a href="{{backHref}}" aria-label="Cancel and go back"', '<a %s aria-label="Cancel and go back"' % (CLICK % 'back'))
s = rep(s, '<a href="{{backHref}}" style="height: 52px', '<a %s style="height: 52px' % (CLICK % 'save'))
s = rep(s, 'color: #5A6478">Nur Aisyah</div>', 'color: #5A6478">{{student}}</div>')
s = rep(s, '<button style="width: 100%; height: 52px; background: #FFFFFF; border: 1px solid #E2E5EC; border-radius: 14px; padding: 0 14px; display: flex; align-items: center; justify-content: space-between; color: #1B2A4A; font-size: 15px; font-weight: 600; box-sizing: border-box">25 Dec 2026',
        '<button onClick="{{openCal}}" aria-label="Choose payment date" style="width: 100%; height: 52px; background: #FFFFFF; border: 1px solid #E2E5EC; border-radius: 14px; padding: 0 14px; display: flex; align-items: center; justify-content: space-between; color: #1B2A4A; font-size: 15px; font-weight: 600; box-sizing: border-box">{{dateText}}')
s = s[:s.rindex('</div>')] + '<sc-if value="{{calOpen}}"><div onClick="{{closeCal}}" style="position: absolute; inset: 0; background: rgba(27,42,74,0.45)"></div>\n<div role="dialog" aria-label="Choose date" style="position: absolute; bottom: 90px; left: 20px; right: 20px; background: #FFFFFF; border-radius: 18px; box-shadow: 0 12px 32px rgba(27,42,74,0.18); padding: 14px 14px 16px">\n' + CAL + '</div></sc-if>\n</div>'
s = rep(s, 'max-height: 620px', 'max-height: 75%')
T['AddPayment'] = s

# ---------- Payments log
s = tabs(load('Payments'))
a = '<a href="Student.dc.html" style="flex: none; height: 64px;'
s = rep(s, a, SW1 % ('14px', 'r', 'r') + '<a ' + CLICK % 'r.open' + ' ' + EV % (('r',) * 4) + 'style="position: relative; touch-action: pan-y; transform: translateX({{r.x}}px); transition: {{r.trans}}; height: 64px;')
s = rep(s, '{{r.what}}</span>\n</span>\n</a>\n</sc-for>', '{{r.what}}</span>\n</span>\n</a></div>\n</sc-for>')
s = rep(s, 'href="VenueReport.dc.html" aria-label="Venue report"', CLICK % 'venues' + ' aria-label="Venue report"')
T['Payments'] = s

# ---------- Venue report
s = load('VenueReport')
s = rep(s, 'href="Payments.dc.html"', CLICK % 'back')
s = rep(s, '<button aria-label="Share PDF"', '<button onClick="{{share}}" aria-label="Share PDF"')
s = rep(s, 'href="Student.dc.html"', CLICK % 'r.open', 2)
T['VenueReport'] = s

# ---------- Send report
s = fade(load('ShareReport'))
s = rep(s, 'href="Student.dc.html"', CLICK % 'back')
s = rep(s, 'color: #5A6478">Nur Aisyah</div>', 'color: #5A6478">{{student}}</div>')
s = rep(s, 'margin: 0 4px 8px">Student</div>', 'margin: 0 4px 8px">{{role}}</div>')  # a coach's report uses the same page
i = s.index('<div style="width: 357px; height: 505px;'); j = s.index('<div style="padding: 10px 16px 16px">\n<button onClick="{{shareFromPreview}}"')
s = s[:i] + '<sc-for list="{{pages}}" as="p"><img src="{{p.src}}" alt="{{p.alt}}" style="width: 100%; max-width: 480px; display: block; border-radius: 4px; box-shadow: 0 8px 24px rgba(0,0,0,0.35); background: #FFFFFF; flex: none"></sc-for>\n</div>\n' + s[j:]
s = rep(s, 'padding: 0 16px 16px; display: flex; justify-content: center">', 'padding: 0 16px 16px; display: flex; flex-direction: column; align-items: center; gap: 14px">')
s = rep(s, '<span style="font-size: 15px; font-weight: 600; padding-left: 6px">{{fileName}}', '<span style="min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 600; padding-left: 6px">{{fileName}}')
i = s.index('<sc-if value="{{shareOpen}}"'); s = s[:i] + '</div>'   # Android draws the real share sheet
T['ShareReport'] = s

# ---------- Settings
s = tabs(load('Settings'))
s = rep(s, 'href="ClassSetup.dc.html" aria-label="Add class"', CLICK % 'add' + ' aria-label="Add class"')
i = s.index('<div style="display: flex; gap: 12px; padding: 0 14px; border-bottom: 1px solid #EEF0F4;">'); j = s.index('</section>', i)
week = s[i:j]
one = re.search(r'<a href="ClassSetup.dc.html" style="([^"]*)">(.*?)</a>', week, re.S)
row = one[0].replace('href="ClassSetup.dc.html"', CLICK % 'c.open').replace('Taman Desa Hall', '{{c.venue}}').replace('7:00 to 8:00 PM', '{{c.time}}').replace('padding: 6px 0;', 'padding: 6px 0; border-top: {{c.line}};')
assert '{{c.venue}}' in row and '{{c.time}}' in row and '{{c.line}}' in row
s = s[:i] + '''<sc-for list="{{week}}" as="d"><div style="display: flex; gap: 12px; padding: 0 14px; border-bottom: {{d.line}}"><div style="width: 36px; flex: none; padding-top: 15px; font-size: 13px; font-weight: 700; color: #1B2A4A">{{d.name}}</div><div style="flex: 1; min-width: 0"><sc-if value="{{d.none}}"><div style="min-height: 48px; display: flex; align-items: center; font-size: 13px; color: #8A93A6">No class</div></sc-if><sc-for list="{{d.classes}}" as="c">''' + row + '''</sc-for></div></div></sc-for>
</div>
''' + s[j:]
s = rep(s, '<span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px"><span style="font-size: 14px; font-weight: 600">Google Sheet</span>', '<span onClick="{{openConnect}}" role="button" tabindex="0" style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px"><span style="font-size: 14px; font-weight: 600">Google Sheet</span>')
s = rep(s, '<span style="flex: none; font-size: 12px; font-weight: 600; padding: 4px 9px; border-radius: 10px; background: #E3F3E8; color: #1E6B34">Connected</span>', '<span onClick="{{openConnect}}" style="flex: none; font-size: 12px; font-weight: 600; padding: 4px 9px; border-radius: 10px; background: {{pillBg}}; color: {{pillFg}}">{{pill}}</span>')
i = s.index('</section>\n</div>\n<div data-fade')
H2 = '<h2 style="font-size: 13px; font-weight: 600; color: #1B2A4A; margin: 0 4px 8px">'
s = s[:i] + '</section>\n<section>\n' + H2 + '''App</h2>
<div style="background: #FFFFFF; border: 1px solid #E2E5EC; border-radius: 16px">
<div style="display: flex; align-items: center; gap: 10px; min-height: 64px; padding: 8px 12px 8px 14px; box-sizing: border-box"><span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px"><span style="font-size: 14px; font-weight: 600">Version {{version}}</span><sc-if value="{{updateText}}"><span aria-live="polite" style="font-size: 12px; color: {{updateColor}}">{{updateText}}</span></sc-if></span><button onClick="{{checkUpdate}}" disabled="{{updateBusy}}" style="flex: none; height: 44px; padding: 0 14px; border-radius: 12px; border: 1px solid {{updBorder}}; background: {{updBg}}; color: {{updFg}}; font-size: 14px; font-weight: 600">{{updateLabel}}</button></div>
</div>
''' + s[i:]
T['Settings'] = s

# ---------- Edit class
s = fade(load('ClassSetup'))
s = rep(s, 'href="Settings.dc.html" aria-label="Back to settings"', CLICK % 'back' + ' aria-label="Back to settings"')
s = rep(s, '700">Edit class</h1>', '700">{{title}}</h1>')
s = rep(s, '<a href="Settings.dc.html" style="height: 52px', '<a %s style="height: 52px' % (CLICK % 'save'))
for w in ('start', 'end'):
    L = 'Start' if w == 'start' else 'End'
    s = rep(s, '<input value="{{t.%s}}" aria-label="%s time" style="width: 84px; height: 38px; box-sizing: border-box; border: 1px solid #D5D9E2; border-radius: 10px; padding: 0 8px;' % (w, L),
        '<button onClick="{{t.pick%s}}" aria-label="%s time" style="width: 84px; height: 38px; box-sizing: border-box; border: 1px solid {{t.border%s}}; background: #FFFFFF; border-radius: 10px; padding: 0 4px;' % (L, L, L))
s = re.sub(r'(<button onClick="\{\{t\.pickStart\}\}"[^>]*>)', r'\1{{t.start}}</button>', s)
s = re.sub(r'(<button onClick="\{\{t\.pickEnd\}\}"[^>]*>)', r'\1{{t.end}}</button>', s)
s = rep(s, 'No students yet. Tap "Add students".', 'No students yet')
s = rep(s, '<button style="height: 44px; border: 0; background: transparent; color: #C8102E; font-size: 14px; font-weight: 600">Delete this class</button>', '<sc-if value="{{canDelete}}">' + DELETE_SLIDER + '</sc-if>')
i = s.index('aria-label="Add students" style="position: absolute'); s = s[:i].replace('max-height: 640px', 'max-height: 76%') + s[i:].replace('max-height: 640px', 'height: 76%')
s = rep(s, '<sc-if value="{{pickerOpen}}"', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'time_wheel.html')).read() + '<sc-if value="{{pickerOpen}}"')
T['ClassSetup'] = s

# ---------- Pop-ups, same look as the Cancel class pop-up
c = CONFIRM[CONFIRM.index('>') + 1:]
T['Dialog'] = c.replace('position: absolute; inset: 0;', 'position: absolute; inset: 0; font-family: Inter, sans-serif; color: #1B2A4A;', 1)
d = T['Dialog']
DIALOG = T['Dialog']
d = between(d, '<div style="width: 44px; height: 44px; border-radius: 22px;', '<h2 id="cc-title"')
d = between(d, '<p style="margin: 8px 0 0;', '<div style="display: flex; gap: 10px; margin-top: 20px">',
  '''<div style="margin-top: 16px; background: #FFFFFF; border: 1px solid {{fieldBorder}}; border-radius: 14px; height: 52px; padding: 0 14px; display: flex; align-items: center"><input value="{{code}}" onChange="{{setCode}}" aria-label="Connection code" placeholder="Connection code" autocomplete="off" autocapitalize="off" spellcheck="false" style="flex: 1; min-width: 0; border: 0; outline: none; background: transparent; font-size: 15px; color: #1B2A4A"></div>
<sc-if value="{{error}}"><p style="margin: 8px 4px 0; font-size: 12px; color: #C8102E">{{error}}</p></sc-if>
''')
PAY_ROWS = '''<div style="margin-top: 12px"><sc-for list="{{dlgRows}}" as="l" hint-placeholder-count="5"><div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid #EEF0F4; font-size: 14px; line-height: 1.4"><span style="flex: none; color: #5A6478">{{l.label}}</span><span style="min-width: 0; text-align: right; font-weight: 600">{{l.value}}</span></div></sc-for></div>
'''
T['PayConfirm'] = between(between(T['Dialog'], '<div style="width: 44px; height: 44px; border-radius: 22px;', '<h2 id="cc-title"'), '<p style="margin: 8px 0 0;', '<div style="display: flex; gap: 10px; margin-top: 20px">', PAY_ROWS)
T['Connect'] = rep(d, '<button onClick="{{dlgYes}}"', '<button onClick="{{dlgYes}}" disabled="{{busy}}"')

# a pop-up that only informs has one button
i = DIALOG.index('<button onClick="{{dlgYes}}"'); j = DIALOG.index('</button>', i) + 9
T['Dialog'] = DIALOG[:i] + '<sc-if value="{{dlgCan}}">' + DIALOG[i:j] + '</sc-if>' + DIALOG[j:]

# ---------- Stock
s = tabs(load('Stock'))
s = rep(s, 'href="StockAdd.dc.html"', CLICK % 'add')
s = rep(s, 'href="StockItem.dc.html"', CLICK % 'it.open')
T['Stock'] = s
s = load('StockItem')
s = rep(s, 'href="Stock.dc.html"', CLICK % 'back')
s = rep(s, 'href="StockEdit.dc.html"', CLICK % 'edit')
s = rep(s, '>Uniform</h1>', '>{{name}}</h1>')
s = rep(s, 'ref="{{scrollBox}}" onScroll="{{onScroll}}" ', '')
T['StockItem'] = s
for n, back in (('StockAdd', 'Stock'), ('StockEdit', 'StockItem')):
    s = fade(load(n))
    s = rep(s, 'href="%s.dc.html" aria-label="Go back"' % back, CLICK % 'back' + ' aria-label="Go back"')
    s = rep(s, '<a href="%s.dc.html" style="height: 52px' % back, '<a %s style="height: 52px' % (CLICK % 'save'))
    s = rep(s, 'maxLength="3"', '')  # a long number typed or pasted is cut by the app itself
    if n == 'StockEdit': s = s[:s.index('<sc-if value="{{popOpen}}"')] + '</div>'   # the app shows its own pop-up, same look
    T[n] = s

# ---------- Opening screen (plays once)
raw = open(os.path.join(SRC, 'Splash.dc.html')).read()
s = rep(load('Splash'), '<a href="Main.dc.html" class="sp" aria-label="Open Today"', '<div class="sp"')
T['Splash'] = rep(s, '</a>', '</div>')
css = re.search(r'<style>(.*?)</style>', raw, re.S)[1].replace('body{margin:0}', '')
css = rep(css, 'animation-iteration-count:infinite', 'animation-iteration-count:1;animation-fill-mode:both')

for k, v in T.items():
    assert '.dc.html' not in v, k
    v = re.sub(r'\son([A-Z][a-zA-Z]*)="', lambda m: ' data-ev-' + {'change': 'input'}.get(m[1].lower(), m[1].lower()) + '="', v)
    v = re.sub(r'\s(hint-[a-z-]+)="[^"]*"', '', v)
    v = v.replace('inset: 0;', 'top: 0; right: 0; bottom: 0; left: 0;')  # phones with an old web engine
    assert 'inset:' not in v, k
    T[k] = v
open(OUT, 'w').write('/* Made by tools/build_templates.py from the agreed design. Do not edit by hand. */\nwindow.TEMPLATES = ' + json.dumps(T, ensure_ascii=False, indent=0) + ';\nwindow.SPLASH_CSS = ' + json.dumps(css) + ';\n')
print('ok', {k: len(v) for k, v in T.items()})
