"""Actual server regression tests for reviewer login; no fal key or calls."""
import base64
import http.client
import json
import os
import socket
import subprocess
import time
import urllib.parse
import uuid

PASSWORD = "fixture-reviewer-password-only"


def start(host):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {**os.environ, "HOST":host, "PORT":str(port), "TEST_FIXTURE":"true",
           "LIVE_ENABLED":"false", "LOCAL_ENABLED":"false", "FAL_KEY":"",
           "STUDIO_PASSWORD":PASSWORD, "MAX_FIXTURE_TURNS":"1"}
    proc = subprocess.Popen(["node", "dist/src/server.js"], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(60):
        if proc.poll() is not None:
            raise RuntimeError(proc.stdout.read().decode())
        try:
            request(port, "/", expected=200, headers={"Accept":"text/html"})
            return port, proc
        except OSError:
            time.sleep(.1)
    proc.terminate()
    proc.wait(timeout=5)
    raise RuntimeError("Server startup timed out")


def request(port,path,method="GET",expected=200,headers=None,data=None):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    try:
        c.request(method,path,body=data,headers=headers or {})
        r=c.getresponse()
        body=r.read()
        assert r.status==expected,(path,r.status,expected,body[:150])
        return body,dict(r.getheaders())
    finally:
        c.close()


def form(port,passphrase=PASSWORD,origin=None):
    return {"Content-Type":"application/x-www-form-urlencoded","Origin":origin or f"http://127.0.0.1:{port}"},urllib.parse.urlencode({"username":"studio","password":passphrase})


def stop(proc):
    proc.terminate()
    proc.wait(timeout=5)


port,p=start("127.0.0.1")
try:
    page, h=request(port,"/",headers={"Accept":"text/html"})
    assert b"Welcome to Form Studio" in page and "WWW-Authenticate" not in h and h["Cache-Control"]=="no-store"
    request(port,"/login.css")
    _,h=request(port,"/api/config",expected=401)
    assert h["WWW-Authenticate"].startswith("Basic")
    request(port,"/app.js",expected=401)
    headers,data=form(port,origin="https://foreign.example")
    request(port,"/login","POST",403,headers,data)
    headers,data=form(port,passphrase="wrong")
    _,h=request(port,"/login","POST",401,headers,data)
    assert "Set-Cookie" not in h and "WWW-Authenticate" not in h
    headers,data=form(port)
    _,h=request(port,"/login","POST",303,headers,data)
    assert h["Location"]=="/" and "HttpOnly" in h["Set-Cookie"] and "SameSite=Strict" in h["Set-Cookie"]
    cookie=h["Set-Cookie"].split(";")[0]
    page,_=request(port,"/",headers={"Cookie":cookie})
    assert b"What will you create?" in page and b"Sign out" in page
    assert json.loads(request(port,"/api/config",headers={"Cookie":cookie})[0])["mode"]=="fixture"
    request(port,"/api/config",expected=401,headers={"Cookie":"form_session="+"0"*64})
    auth="Basic "+base64.b64encode(("studio:"+PASSWORD).encode()).decode()
    request(port,"/api/config",headers={"Authorization":auth})
    payload=json.dumps({"key":str(uuid.uuid4()),"prompt":"Create one image","consent":True})
    mutation={"Cookie":cookie,"Content-Type":"application/json"}
    request(port,"/api/jobs","POST",403,mutation,payload)
    request(port,"/api/jobs","POST",403,{**mutation,"Origin":"https://foreign.example"},payload)
    request(port,"/api/jobs","POST",200,{**mutation,"Origin":f"http://127.0.0.1:{port}"},payload)
    request(port,"/logout","POST",403,{"Cookie":cookie,"Origin":"https://foreign.example"},b"")
    _,h=request(port,"/logout","POST",303,{"Cookie":cookie,"Origin":f"http://127.0.0.1:{port}"},b"")
    assert "Max-Age=0" in h["Set-Cookie"]
    request(port,"/api/config",expected=401,headers={"Cookie":cookie})
    for _ in range(8):
        headers,data=form(port,passphrase="wrong")
        request(port,"/login","POST",401,headers,data)
    headers,data=form(port)
    _,h=request(port,"/login","POST",429,headers,data)
    assert h["Retry-After"]=="60"
    print("PASS branded login, generic rejection, Basic API, cookie session, CSRF, fixture call, logout, anti-brute-force")
finally:
    stop(p)

port,p=start("0.0.0.0")
try:
    headers,data=form(port)
    request(port,"/login","POST",403,headers,data)
    headers,data=form(port,origin=f"https://127.0.0.1:{port}")
    _,h=request(port,"/login","POST",303,headers,data)
    cookie=h["Set-Cookie"]
    assert cookie.startswith("__Host-form_session=") and "Secure" in cookie and "HttpOnly" in cookie and "SameSite=Strict" in cookie
    print("PASS remotely bound secure cookie and HTTPS origin enforcement")
finally:
    stop(p)
