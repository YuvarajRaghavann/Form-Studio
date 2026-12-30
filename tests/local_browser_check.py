"""Real CPU inference through the actual UI. Requires setup plus Chromium/Playwright.
Does not call fal. Set LOCAL_SD_CLI, LOCAL_SD_MODEL, optionally LOCAL_SD_THREADS / LOCAL_SD_STEPS.
Use an external EVIDENCE_DIR or the ignored .local-output/evidence directory."""
import json, os, pathlib, struct, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright

root = pathlib.Path.cwd()
cli = os.environ.get('LOCAL_SD_CLI',str(root/'.local-model/bin'/('sd-cli.exe' if os.name=='nt' else 'sd-cli')))
model = os.environ.get('LOCAL_SD_MODEL',str(root/'.local-model/sd15.safetensors'))
evidence = pathlib.Path(os.environ.get('EVIDENCE_DIR',str(root/'.local-output/evidence'))).resolve()
evidence.mkdir(parents=True,exist_ok=True)
port=39179
profile=os.environ.get('LOCAL_SD_PROFILE','sd15')
label='Realistic Vision v6.0 B1 (SD1.5)' if profile=='realistic' else 'Stable Diffusion v1.5'
mode_badge='Local · Realistic Vision' if profile=='realistic' else 'Local · SD 1.5'
url=f'http://127.0.0.1:{port}'
env={**os.environ,'HOST':'127.0.0.1','PORT':str(port),'LOCAL_ENABLED':'true','LIVE_ENABLED':'false','TEST_FIXTURE':'false','FAL_KEY':'','STUDIO_PASSWORD':'','LOCAL_SD_CLI':cli,'LOCAL_SD_MODEL':model,'LOCAL_SD_THREADS':os.environ.get('LOCAL_SD_THREADS','4'),'LOCAL_SD_STEPS':os.environ.get('LOCAL_SD_STEPS','16'),'LOCAL_OUTPUT_DIR':str(evidence/'outputs'),'MAX_LOCAL_TURNS':'6'}
log=(evidence/'server.log').open('w',encoding='utf-8')
proc=subprocess.Popen(['node','dist/src/server.js'],env=env,stdout=log,stderr=log)
results=[]
def run_image(page, name, prompt):
    page.locator('#prompt').fill(prompt)
    page.locator('#send').click()
    page.get_by_role('button',name='Approve generation').wait_for(timeout=10000)
    assert 'No cloud credits' in page.locator('#pending').inner_text()
    started=time.monotonic()
    page.get_by_role('button',name='Approve generation').click()
    page.get_by_text('is rendering on CPU.',exact=False).wait_for(timeout=10000)
    page.wait_for_function("""() => {
      const last = [...document.querySelectorAll('.message.assistant')].at(-1);
      return last && (last.textContent.includes('Generated locally using ') || last.textContent.includes('Local image generation failed'));
    }""",timeout=int(os.environ.get("LOCAL_TEST_TIMEOUT_MINUTES","35"))*60*1000)
    message=page.locator('.message.assistant').last
    assert 'Generated locally using '+label in message.inner_text(),message.inner_text()
    image=message.locator('img').last
    image.wait_for()
    page.wait_for_function("() => [...document.querySelectorAll('.media img')].at(-1)?.naturalWidth > 0",timeout=10000)
    src=image.get_attribute('src')
    assert src and src.startswith('/api/local-media/'),src
    data=urllib.request.urlopen(url+src,timeout=10).read()
    assert data[:8]==b'\x89PNG\r\n\x1a\n'
    width,height=struct.unpack('>II',data[16:24])
    out=evidence/(name+'.png');out.write_bytes(data)
    image.click();assert page.locator('#image-dialog').is_visible();page.get_by_role('button',name='Close',exact=True).click()
    page.screenshot(path=str(evidence/(name+'-ui.png')),full_page=True)
    result={'test':name,'prompt':prompt,'size':[width,height],'elapsed_wall_seconds':round(time.monotonic()-started,1),'message':message.inner_text(),'bytes':len(data),'source':label+' CPU, no fal calls'}
    results.append(result);(evidence/'results.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
    print(json.dumps(result),flush=True)
    return data

try:
    for _ in range(60):
        try:
            config=json.load(urllib.request.urlopen(url+'/api/config',timeout=1));assert config['mode']=='local';break
        except OSError:time.sleep(.2)
    else:raise RuntimeError('Server startup failed; check server.log')
    with sync_playwright() as p:
        path=os.environ.get('CHROMIUM_PATH')
        browser=p.chromium.launch(**({'executable_path':path} if path else {}),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
        page.goto(url)
        page.get_by_text(mode_badge,exact=True).wait_for()
        quick = os.environ.get('LOCAL_TEST_QUICK')=='1'
        if os.environ.get('LOCAL_TEST_RATIO'):page.locator('#ratio').select_option(os.environ['LOCAL_TEST_RATIO'])
        first=run_image(page,'local-generation',os.environ.get('LOCAL_TEST_PROMPT','A professional studio product photograph of a single cobalt blue ceramic coffee mug on a beige tabletop, soft window lighting, minimalist composition, realistic, high detail'))
        if not quick:
            page.get_by_role('button',name='Refine this').last.click()
            assert page.locator('#attachment img').is_visible()
            second=run_image(page,'local-refinement','A studio product photograph of a cobalt blue ceramic coffee mug, on warm terracotta background, soft warm light, realistic')
            assert first!=second,'Refined result should be a new image'
        page.get_by_role('button',name='Refine this').last.click()
        page.locator('#prompt').fill('A green version')
        page.locator('#send').click();page.get_by_role('button',name='Decline').click()
        page.get_by_text('Generation declined. No model call was made.',exact=True).wait_for()
        print('PASS local refusal, actual media preview and generated result'+('' if quick else 's (including refinement)'),flush=True)
        browser.close()
finally:
    proc.terminate()
    try:proc.wait(timeout=5)
    except subprocess.TimeoutExpired:proc.kill()
    log.close()
