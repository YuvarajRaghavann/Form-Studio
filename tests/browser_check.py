"""Zero-cost browser checks; run after npm run build. Requires Python Playwright + Chromium.
Set CHROMIUM_PATH to your installed Chromium/Chrome executable, or omit to use Playwright Chromium.
Every generation here is a scripted fixture, never fal.
"""
import base64, os, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1sAAAAASUVORK5CYII=')
def start(port, fixture):
    env={**os.environ,'HOST':'127.0.0.1','PORT':str(port),'TEST_FIXTURE':str(fixture).lower(),'LIVE_ENABLED':'false','STUDIO_PASSWORD':'','MAX_FIXTURE_TURNS':'20'}
    p=subprocess.Popen(['node','dist/src/server.js'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    for _ in range(40):
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{port}/api/config',timeout=1).close(); return p
        except OSError: time.sleep(.15)
    p.terminate(); raise RuntimeError('server startup failed')
preview=start(39170,False); fixture=start(39171,True)
try:
    with sync_playwright() as p:
        path=os.environ.get('CHROMIUM_PATH')
        browser=p.chromium.launch(**({'executable_path':path} if path else {}),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
        page.goto('http://127.0.0.1:39170');page.get_by_text('Preview · no spend').wait_for();assert page.locator('#send').is_disabled();print('PASS preview blocks generation')
        page.goto('http://127.0.0.1:39171');page.locator('#mode').get_by_text('TEST FIXTURE',exact=True).wait_for();page.get_by_role('button',name='Design a product shot',exact=False).click();page.locator('#ratio').select_option('square 1:1');page.locator('#style').select_option('Cinematic');page.locator('#send').click();page.get_by_role('button',name='Approve generation').wait_for();assert 'Aspect ratio preference' in page.locator('.user').inner_text();page.reload();page.get_by_role('button',name='Approve generation').wait_for();print('PASS composer preferences and pending refresh')
        page.get_by_role('button',name='Approve generation').click();page.get_by_text('Agent is working',exact=True).wait_for();page.get_by_text('TEST FIXTURE: static sample image, not generated media.').wait_for();page.wait_for_function("document.querySelector('.media img')?.naturalWidth > 0");print('PASS observed progress and static media rendering')
        page.get_by_role('button',name='Preview',exact=True).click();assert page.locator('#image-dialog').is_visible();page.get_by_role('button',name='Close',exact=True).click();with_download=page.get_by_role('link',name='Download sample',exact=True).first
        with page.expect_download() as download: with_download.click()
        assert download.value.suggested_filename.endswith('.png');print('PASS preview and local sample download')
        page.get_by_role('button',name='Refine this').click();assert page.locator('#attachment img').is_visible();page.locator('#prompt').fill('Make the background warmer');page.locator('#send').click();page.get_by_role('button',name='Decline').click();page.get_by_text('TEST FIXTURE: declined.').wait_for();print('PASS refinement and decline')
        page.locator('#sidebar-new').click();assert page.locator('.chat-open').count()==2;page.locator('#search-chats').fill('cobalt');assert page.locator('.chat-open').count()==1;page.locator('.chat-open').click();assert page.get_by_text('TEST FIXTURE: declined.').is_visible();page.locator('#search-chats').fill('');page.locator('.chat-open').filter(has_text='New conversation').click();assert page.locator('#welcome').is_visible();print('PASS search and reopen')
        page.locator('#file').set_input_files({'name':'sample.png','mimeType':'image/png','buffer':PNG});page.locator('#attachment').get_by_text('sample.png',exact=False).wait_for();page.get_by_role('button',name='Remove').click();assert not page.locator('#attachment').is_visible();page.locator('#file').set_input_files({'name':'sample.png','mimeType':'image/png','buffer':PNG});page.locator('#prompt').fill('Edit this image');page.locator('#send').click();page.get_by_role('button',name='Decline').click();print('PASS attachment preview, removal and decline')
        page.locator('#mode').click();page.get_by_role('button',name='Test clarification').click();page.locator('#send').click();page.get_by_text('Clean editorial',exact=True).click();page.get_by_role('button',name='Continue',exact=True).click();page.get_by_role('button',name='Decline').click();print('PASS clarification through review')
        page.locator('#mode').click();page.get_by_role('button',name='Test failure').click();page.locator('#send').click();page.get_by_role('button',name='Approve generation').click();page.get_by_text('Task did not complete',exact=True).wait_for();page.locator('#status').get_by_role('button',name='Reuse prompt').click();assert '[failure]' in page.locator('#prompt').input_value();print('PASS terminal failure and explicit prompt reuse')
        page.get_by_role('button',name='Switch to dark theme').click();assert page.locator('html').evaluate("e=>e.classList.contains('dark')");page.reload();assert page.locator('html').evaluate("e=>e.classList.contains('dark')");page.set_viewport_size({'width':390,'height':844});page.get_by_role('button',name='Close history',exact=True).first.click();assert page.evaluate('document.documentElement.scrollWidth <= innerWidth');print('PASS theme persistence and mobile overflow')
        browser.close()
finally:
    for proc in [preview,fixture]: proc.terminate();proc.wait(timeout=5)
