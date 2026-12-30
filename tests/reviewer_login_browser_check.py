"""Check actual mobile and desktop reviewer login using fixture-only server."""
import os
import socket
import subprocess
import time

from playwright.sync_api import sync_playwright

PASSWORD="fixture-reviewer-password-only"
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0)); port=sock.getsockname()[1]
env={**os.environ,"HOST":"127.0.0.1","PORT":str(port),"TEST_FIXTURE":"true",
     "LIVE_ENABLED":"false","LOCAL_ENABLED":"false","FAL_KEY":"","STUDIO_PASSWORD":PASSWORD}
proc=subprocess.Popen(["node","dist/src/server.js"],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
try:
    for _ in range(50):
        if proc.poll() is not None:
            raise RuntimeError(proc.stdout.read().decode())
        try:
            with socket.create_connection(("127.0.0.1",port),timeout=0.1): break
        except OSError: time.sleep(.1)
    with sync_playwright() as p:
        path=os.environ.get("CHROMIUM_PATH")
        browser=p.chromium.launch(**({"executable_path":path} if path else {}),args=["--no-sandbox"])
        for width,height in [(390,844),(1440,900)]:
            ctx=browser.new_context(viewport={"width":width,"height":height})
            page=ctx.new_page()
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto(f"http://127.0.0.1:{port}")
            assert page.get_by_role("heading",name="Welcome to Form Studio.").is_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert page.get_by_role("button",name="Sign in").is_visible()
            page.get_by_label("Password",exact=True).fill("incorrect")
            page.get_by_role("button",name="Sign in").click()
            page.get_by_role("alert").wait_for(timeout=8000)
            page.get_by_label("Password",exact=True).fill(PASSWORD)
            page.get_by_role("button",name="Sign in").click()
            page.get_by_text("TEST FIXTURE",exact=True).wait_for()
            if not page.get_by_role("button",name="Sign out").is_visible():
                page.get_by_role("button",name="Toggle history").click()
            page.get_by_role("button",name="Sign out").click()
            page.get_by_role("heading",name="Welcome to Form Studio.").wait_for()
            assert not errors,errors
            ctx.close()
        browser.close()
    print("PASS real browser mobile/desktop login, invalid password, signed-in workspace, sign out; no overflow or page errors")
finally:
    proc.terminate()
    proc.wait(timeout=5)
