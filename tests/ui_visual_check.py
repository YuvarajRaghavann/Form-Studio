"""UI-only visual acceptance checks in fixture mode. Never generates AI media.
Run after npm run build; set CHROMIUM_PATH optionally and FORM_VISUAL_DIR for captures.
"""
import os, subprocess, time, tempfile, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
proof=Path(os.environ.get('FORM_VISUAL_DIR', str(Path(tempfile.gettempdir())/'form-studio-ui-checks'))); proof.mkdir(parents=True,exist_ok=True)
env={**os.environ,'HOST':'127.0.0.1','PORT':'39222','LIVE_ENABLED':'false','LOCAL_ENABLED':'false','TEST_FIXTURE':'true','STUDIO_PASSWORD':'','MAX_FIXTURE_TURNS':'20'}
proc=subprocess.Popen(['node','dist/src/server.js'],cwd=root,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
try:
    for i in range(60):
        try: urllib.request.urlopen('http://127.0.0.1:39222/api/config',timeout=1).close(); break
        except OSError: time.sleep(.2)
    else: raise RuntimeError('server startup failed')
    with sync_playwright() as p:
        path=os.environ.get('CHROMIUM_PATH')
        b=p.chromium.launch(**({'executable_path':path} if path else {}),args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
        page=b.new_page(viewport={'width':1440,'height':900})
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        url='http://127.0.0.1:39222'
        page.goto(url)
        page.locator('#mode').get_by_text('TEST FIXTURE',exact=True).wait_for()
        assert not page.locator('#note').is_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert page.evaluate("document.querySelector('#welcome').getBoundingClientRect().bottom <= document.querySelector('#composer').getBoundingClientRect().top"), 'welcome must not overlap the composer'
        page.screenshot(path=str(proof/'desktop-home.png'),animations='disabled')
        page.locator('#mode').click()
        assert page.get_by_text('Scripted UI scenarios use static sample media. No AI calls or credits.').is_visible()
        page.locator('#mode').click()
        page.get_by_role('button',name='Design a product shot',exact=False).click()
        page.locator('#send').click()
        page.get_by_role('button',name='Approve generation').wait_for()
        assert page.get_by_text('Run the scripted sample? This is a test, not a generated image.').is_visible()
        page.get_by_role('button',name='Approve generation').scroll_into_view_if_needed()
        page.screenshot(path=str(proof/'desktop-approval.png'),animations='disabled')
        page.get_by_role('button',name='Approve generation').click()
        page.get_by_text('Agent is working',exact=True).wait_for()
        page.get_by_text('TEST FIXTURE: static sample image, not generated media.').wait_for()
        page.wait_for_function("document.querySelector('.media img')?.naturalWidth > 0")
        page.wait_for_timeout(500)
        page.get_by_role('button',name='Refine this').scroll_into_view_if_needed()
        page.screenshot(path=str(proof/'desktop-result.png'),animations='disabled')
        page.get_by_role('button',name='Preview',exact=True).click()
        assert page.locator('#image-dialog').is_visible()
        page.get_by_role('button',name='Close',exact=True).click()
        page.get_by_role('button',name='Refine this').click()
        assert page.locator('#attachment img').is_visible()
        m=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        m.goto(url);m.locator('#mode').get_by_text('TEST FIXTURE',exact=True).wait_for()
        assert m.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert m.evaluate("document.querySelector('#welcome').getBoundingClientRect().bottom <= document.querySelector('#composer').getBoundingClientRect().top"), 'mobile welcome must not overlap the composer'
        m.screenshot(path=str(proof/'mobile-home.png'),animations='disabled')
        m.get_by_role('button',name='Design a product shot',exact=False).click()
        m.locator('#send').click();m.get_by_role('button',name='Approve generation').wait_for()
        m.get_by_role('button',name='Approve generation').scroll_into_view_if_needed()
        assert m.evaluate('document.documentElement.scrollWidth <= innerWidth')
        m.screenshot(path=str(proof/'mobile-approval.png'),animations='disabled')
        m.get_by_role('button',name='Approve generation').click()
        m.get_by_text('TEST FIXTURE: static sample image, not generated media.').wait_for()
        m.wait_for_function("document.querySelector('.media img')?.naturalWidth > 0")
        m.wait_for_timeout(500)
        m.get_by_role('button',name='Refine this').scroll_into_view_if_needed()
        m.screenshot(path=str(proof/'mobile-result.png'),animations='disabled')
        assert not errors,errors
        print('PASS desktop and mobile visual interaction; mode disclosure, approval, progress, static sample, preview, refine; no page errors')
        b.close()
finally:
    proc.terminate();proc.wait(timeout=10)
