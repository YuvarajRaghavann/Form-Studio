"""Zero-spend desktop/mobile live-contract UI checks with every API response mocked.
The static server runs preview mode and the browser blocks nonlocal network.
Run after npm run build; requires Python Playwright and Chromium.
"""
import json, os, subprocess, time, urllib.request
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

PORT = 39179
BASE = f'http://127.0.0.1:{PORT}'
env = {**os.environ, 'HOST':'127.0.0.1', 'PORT':str(PORT), 'TEST_FIXTURE':'false',
       'LIVE_ENABLED':'false', 'LOCAL_ENABLED':'false', 'STUDIO_PASSWORD':'', 'FAL_KEY':''}
server = subprocess.Popen(['node', 'dist/src/server.js'], env=env,
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(40):
        try:
            urllib.request.urlopen(BASE+'/api/config', timeout=1).close()
            break
        except OSError:
            time.sleep(.15)
    else:
        raise RuntimeError('preview server startup failed')
    with sync_playwright() as p:
        chromium = os.environ.get('CHROMIUM_PATH')
        browser = p.chromium.launch(**({'executable_path':chromium} if chromium else {}),
                                    args=['--no-sandbox'])
        for viewport in [{'width':1440,'height':900}, {'width':390,'height':844}]:
            for scenario in ['normal', 'approval', 'decline', 'clarification']:
                page = browser.new_page(viewport=viewport)
                requests, answers, dialogs = [], [], []
                page.on('dialog', lambda dialog: (dialogs.append(dialog.message), dialog.dismiss()))
                approval = {'id':'required', 'kind':'approval', 'status':'pending',
                            'prompt':'Approve generation estimated at $0.003?',
                            'accepted_answers':['approve','reject']}
                clarification = {'id':'needed', 'kind':'clarification', 'status':'pending',
                                 'prompt':'Which referenced subject should I use?',
                                 'questions':[{'id':'subject', 'text':'Choose a subject',
                                               'multiple':False, 'allow_text':False,
                                               'options':[{'id':'a','label':'First subject'},
                                                          {'id':'b','label':'Second subject'}]}]}
                def view(pending=None, done=False, declined=False):
                    return {'key':requests[0]['key'], 'state':'accepted', 'remaining':2,
                            'snapshot':{'id':'response','status':'completed' if done else 'in_progress',
                                        'output_text':('No image generated.' if declined else 'Created.') if done else ('Your approval is needed at $0.003.' if pending == approval else ''),
                                        'pending_inputs':[pending] if pending else [],
                                        'artifacts':[{'id':'sample','media_type':'image','files':[{
                                            'role':'output','url':BASE+'/fixture.png','mime_type':'image/png'}]}] if done and not declined else [],
                                        'fal':{'conversation_id':'conversation','sequence_number':2 if done else 1,
                                               'phase':'finished' if done else ('waiting_for_input' if pending else 'running')}}}
                def handle(route):
                    u = urlparse(route.request.url)
                    if u.netloc != urlparse(BASE).netloc:
                        route.abort()
                        return
                    if not u.path.startswith('/api/'):
                        route.continue_()
                        return
                    if u.path == '/api/config':
                        payload = {'mode':'live','remaining':3,'sessionId':'mock-session'}
                    elif u.path == '/api/jobs' and route.request.method == 'POST':
                        requests.append(route.request.post_data_json)
                        payload = view(approval if scenario in ('approval','decline') else clarification if scenario == 'clarification' else None)
                    elif u.path.endswith('/answer') and route.request.method == 'POST':
                        answers.append(route.request.post_data_json)
                        payload = view(done=True, declined=scenario=='decline')
                    elif u.path.startswith('/api/jobs/'):
                        payload = view(done=True)
                    else:
                        route.abort()
                        return
                    route.fulfill(status=200, content_type='application/json', body=json.dumps(payload))
                page.route('**/*', handle)
                page.goto(BASE)
                page.locator('#mode').get_by_text('Studio', exact=True).wait_for()
                assert not page.locator('#turn-budget').is_visible()
                page.locator('#prompt').fill('A cobalt blue ceramic mug')
                page.locator('#send').click()
                if scenario in ('approval','decline'):
                    page.get_by_text('Confirm generation', exact=True).wait_for()
                    assert page.locator('#pending').get_by_text(approval['prompt'], exact=True).count()==1
                    assert not page.get_by_text('Your approval is needed at $0.003.', exact=True).is_visible()
                    page.get_by_role('button',name='Approve generation' if scenario=='approval' else 'Decline',exact=True).click()
                    assert answers[0]['answer']['decision']==('approve' if scenario=='approval' else 'reject')
                elif scenario == 'clarification':
                    page.get_by_text('Choose a subject', exact=True).wait_for()
                    page.get_by_text('First subject', exact=True).click()
                    page.get_by_role('button',name='Continue',exact=True).click()
                    assert answers[0]['answer']['answers'][0]['selected_option_ids']==['a']
                if scenario=='decline':
                    page.get_by_text('No image generated.', exact=True).wait_for()
                    assert not page.locator('.media').count()
                else:
                    page.locator('.media img').wait_for()
                    for _ in range(30):
                        if page.locator('.media img').evaluate('image => image.naturalWidth > 0'): break
                        page.wait_for_timeout(100)
                    else: raise AssertionError('Result image not loaded')
                assert len(requests)==1 and requests[0]['consent'] is True
                assert len(answers)==(0 if scenario=='normal' else 1)
                assert not dialogs, dialogs
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                print(f'PASS mocked live {viewport["width"]}px {scenario}: one Create, no native dialog')
                page.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=5)
