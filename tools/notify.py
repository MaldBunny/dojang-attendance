"""Tells every phone with the app that a new version is out. Used by the release build.
Usage: FIREBASE_KEY=<service account json> python3 tools/notify.py <topic> <version> [check]
"check" only asks Google whether the message would be accepted. Never prints the key."""
import base64, json, os, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request

topic, version, check = sys.argv[1], sys.argv[2], len(sys.argv) > 3
k = json.loads(os.environ['FIREBASE_KEY'])
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()
def call(url, data, headers):
    try:
        return json.load(urllib.request.urlopen(urllib.request.Request(url, data, headers), timeout=30))
    except urllib.error.HTTPError as e:
        sys.exit('Google refused: %s %s' % (e.code, json.loads(e.read() or b'{}').get('error')))

now = int(time.time())
body = b64(json.dumps({'alg': 'RS256', 'typ': 'JWT'}).encode()) + '.' + b64(json.dumps({'iss': k['client_email'], 'scope': 'https://www.googleapis.com/auth/firebase.messaging', 'aud': 'https://oauth2.googleapis.com/token', 'iat': now, 'exp': now + 600}).encode())
with tempfile.NamedTemporaryFile('w') as f:
    f.write(k['private_key']); f.flush()
    sig = subprocess.run(['openssl', 'dgst', '-sha256', '-sign', f.name], input=body.encode(), capture_output=True, check=True).stdout
token = call('https://oauth2.googleapis.com/token', urllib.parse.urlencode({'grant_type': 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion': body + '.' + b64(sig)}).encode(), {})['access_token']
call('https://fcm.googleapis.com/v1/projects/%s/messages:send' % k['project_id'],
     json.dumps({'validate_only': check, 'message': {'topic': topic, 'data': {'version': version}, 'android': {'priority': 'HIGH', 'collapse_key': 'update'}}}).encode(),
     {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
print('Google accepted the message for', version, '(check only)' if check else '')
