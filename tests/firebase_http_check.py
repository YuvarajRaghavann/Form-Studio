"""Exercise real auth boundary with no real Firebase credentials, no provider calls.
Run after npm run build. Dummy project config only. Successful Google sign-in
and provider execution require a separately provisioned, authorized project.
"""
import base64
import json
import os
import socket
import subprocess
import time
import urllib.error
import urllib.request
import uuid

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
env = {
    **os.environ,
    "HOST": "0.0.0.0", "PORT": str(port),
    "LIVE_ENABLED": "false", "LOCAL_ENABLED": "false", "TEST_FIXTURE": "false",
    "STUDIO_PASSWORD": "not-a-firebase-bypass-password",
    "FIREBASE_AUTH_ENABLED": "true",
    "FIREBASE_PROJECT_ID": "form-studio-test",
    "FIREBASE_AUTH_DOMAIN": "form-studio-test.firebaseapp.com",
    "FIREBASE_API_KEY": "public-test-web-config-key-not-real",
    "FIREBASE_APP_ID": "1:123456789:web:abcdef1234567890",
    "FIREBASE_ALLOWED_EMAILS": "owner@example.com",
    "FAL_KEY": "",
}

def req(path, expected=200, auth=None, payload=None):
    headers={"Content-Type":"application/json"}
    if auth: headers["Authorization"]=auth
    request=urllib.request.Request(f"http://127.0.0.1:{port}{path}",headers=headers,data=json.dumps(payload).encode() if payload is not None else None)
    try: r=urllib.request.urlopen(request,timeout=7)
    except urllib.error.HTTPError as e: r=e
    with r:
        assert r.status==expected,(path,r.status,expected,r.read())
        return r.read(),r.headers

p=subprocess.Popen(["node","dist/src/server.js"],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
try:
    for _ in range(80):
        if p.poll() is not None: raise RuntimeError(p.stdout.read().decode())
        try: req("/api/auth-config");break
        except OSError:time.sleep(.2)
    else: raise RuntimeError("Firebase preview startup timed out")
    html,headers=req("/")
    assert b"Continue with Google" in html
    assert "https://form-studio-test.firebaseapp.com" in headers["Content-Security-Policy"]
    bundled,_=req("/firebase-browser.js")
    assert len(bundled)>10000
    config=json.loads(req("/api/auth-config")[0])
    assert config["kind"]=="firebase" and config["config"]["projectId"]=="form-studio-test"
    assert set(config["config"])=={"apiKey","authDomain","appId","projectId"} and set(config)=={"kind","config"}
    assert b"not-a-firebase-bypass-password" not in req("/api/auth-config")[0]
    req("/api/config",401)
    req("/api/config",401,auth="Basic "+base64.b64encode(b"studio:not-a-firebase-bypass-password").decode())
    req("/api/jobs",401,payload={"key":str(uuid.uuid4()),"prompt":"test","consent":True})
    # Malformed JWT is rejected by the actual Admin verifier before public cert
    # retrieval or provider access. No test bypass exists in the server.
    req("/api/config",401,auth="Bearer Zm9v.YmFy.YmF6")
    # A forged token claiming the correct project and allowlisted email must
    # still fail cryptographic verification. HS256 must never be accepted.
    def part(value):
        return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")
    now=int(time.time())
    forged=part({"alg":"HS256","kid":"forged"})+"."+part({"sub":"test-owner","aud":"form-studio-test","iss":"https://securetoken.google.com/form-studio-test","iat":now-10,"auth_time":now-10,"exp":now+3600,"email":"owner@example.com","email_verified":True,"firebase":{"sign_in_provider":"google.com"}})+".ZmFrZVNpZ25hdHVyZQ"
    req("/api/config",401,auth="Bearer "+forged)
    print("PASS Firebase public sign-in shell and bundled SDK; private APIs reject missing, Basic and malformed tokens")
finally:
    p.terminate(); p.wait(timeout=8)
