"""Safety regression checks: only provider-free remote preview can be public.

All cases use the actual compiled Node server. Live and local unprotected
startup must fail before any provider can initialize. No real keys or AI calls.
Run after npm run build.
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


def available_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def env_for(port, mode="preview", password="", host="0.0.0.0"):
    return {
        **os.environ,
        "HOST": host,
        "PORT": str(port),
        "STUDIO_PASSWORD": password,
        "LIVE_ENABLED": str(mode == "live").lower(),
        "TEST_FIXTURE": str(mode == "fixture").lower(),
        "LOCAL_ENABLED": str(mode == "local").lower(),
        "LOCAL_SD_PROFILE": "sd15",
        "LOCAL_SD_CLI": "/nonexistent/test-cli",
        "LOCAL_SD_MODEL": "/nonexistent/test-model",
        "LOCAL_SD_THREADS": "2",
        "LOCAL_SD_STEPS": "4",
        "LOCAL_SD_TIMEOUT_MINUTES": "5",
        "FAL_KEY": "",  # never initialize a real API client in this test
    }


def request(port, path, method="GET", expected=200, token=None, data=None):
    headers = {"Content-Type": "application/json"}
    if token is not None:
        headers["Authorization"] = "Basic " + base64.b64encode(token.encode()).decode()
    r = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}",
        method=method,
        headers=headers,
        data=json.dumps(data).encode() if data is not None else None,
    )
    try:
        res = urllib.request.urlopen(r, timeout=3)
    except urllib.error.HTTPError as e:
        res = e
    with res:
        assert res.status == expected, (path, res.status, expected)
        return res.read(), res.headers


def start(mode="preview", password=""):
    port = available_port()
    p = subprocess.Popen(
        ["node", "dist/src/server.js"],
        env=env_for(port, mode, password),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    for _ in range(60):
        if p.poll() is not None:
            raise RuntimeError(p.stdout.read().decode())
        try:
            request(port, "/api/config", expected=401 if password else 200)
            return port, p
        except (OSError, urllib.error.URLError):
            time.sleep(0.1)
    p.terminate()
    p.wait(timeout=5)
    raise RuntimeError("Server startup timed out")


def must_reject(mode, password, host="0.0.0.0"):
    port = available_port()
    p = subprocess.Popen(
        ["node", "dist/src/server.js"],
        env=env_for(port, mode, password, host),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    try:
        output = p.communicate(timeout=8)[0].decode()
        assert p.returncode != 0
        assert "Set STUDIO_PASSWORD to at least 16 characters" in output, output
    except subprocess.TimeoutExpired:
        p.terminate()
        p.wait(timeout=5)
        raise AssertionError(f"Unsafe startup unexpectedly succeeded in {mode}")


payload = {"key": str(uuid.uuid4()), "prompt": "Create one image", "consent": True}
port, p = start()
try:
    html, _ = request(port, "/")
    assert b"What will you create?" in html
    app, _ = request(port, "/app.js")
    assert b"composer" in app
    config = json.loads(request(port, "/api/config")[0])
    assert config["mode"] == "preview"
    request(port, "/api/jobs", "POST", 403, data=payload)
    request(port, "/api/jobs", "POST", 403, data={**payload, "image": "data:image/png;base64,iVBORw0KGgo="})
    request(port, f"/api/jobs/{payload['key']}", expected=404)
    request(port, f"/api/jobs/{payload['key']}/answer", "POST", 404, data={})
    request(port, f"/api/local-media/{payload['key']}.png", expected=404)
    assert json.loads(request(port, "/api/config")[0])["remaining"] == config["remaining"]
    print("PASS anonymous remote preview page, assets, config, and blocked generation/upload")
finally:
    p.terminate()
    p.wait(timeout=5)

password = "fixture-test-password-only"
port, p = start(password=password)
try:
    for path in ["/", "/api/config"]:
        _, headers = request(port, path, expected=401)
        assert headers["WWW-Authenticate"].startswith("Basic")
        request(port, path, expected=401, token="studio:incorrect")
        request(port, path, token=f"studio:{password}")
    config = json.loads(request(port, "/api/config", token=f"studio:{password}")[0])
    assert config["mode"] == "preview"
    request(port, "/api/jobs", "POST", 403, token=f"studio:{password}", data=payload)
    print("PASS optional remote preview Basic auth and blocked job with valid credentials")
finally:
    p.terminate()
    p.wait(timeout=5)

for mode in ["live", "local", "fixture"]:
    must_reject(mode, "")
    must_reject(mode, "short")
must_reject("live", "", host="127.0.0.1")
must_reject("preview", "short")
print("PASS remote live, fixture, local reject missing/weak passwords; loopback live stays protected")
