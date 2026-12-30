"""Actual local Model HTTP smoke test: uses CPU inference, no fal calls.
Run after build and local setup, optionally setting LOCAL_SD_CLI and LOCAL_SD_MODEL."""
import json, os, pathlib, struct, subprocess, time, urllib.request, uuid

root=pathlib.Path.cwd()
evidence=pathlib.Path(os.environ.get('EVIDENCE_DIR',str(root/'.local-output/evidence-http'))).resolve()
evidence.mkdir(parents=True,exist_ok=True)
port=39180
url=f'http://127.0.0.1:{port}'
env={**os.environ,'HOST':'127.0.0.1','PORT':str(port),'LOCAL_ENABLED':'true','LIVE_ENABLED':'false','TEST_FIXTURE':'false','FAL_KEY':'','STUDIO_PASSWORD':'','LOCAL_SD_CLI':os.environ.get('LOCAL_SD_CLI',str(root/'.local-model/bin'/('sd-cli.exe' if os.name=='nt' else 'sd-cli'))),'LOCAL_SD_MODEL':os.environ.get('LOCAL_SD_MODEL',str(root/'.local-model/sd15.safetensors')),'LOCAL_SD_THREADS':os.environ.get('LOCAL_SD_THREADS','4'),'LOCAL_SD_STEPS':os.environ.get('LOCAL_SD_STEPS','16'),'LOCAL_OUTPUT_DIR':str(evidence/'outputs'),'MAX_LOCAL_TURNS':'5'}
log=(evidence/'server.log').open('w',encoding='utf-8')
proc=subprocess.Popen(['node','dist/src/server.js'],env=env,stdout=log,stderr=log)
def call(path,body=None):
    req=urllib.request.Request(url+path,headers={'Content-Type':'application/json'},data=None if body is None else json.dumps(body).encode())
    return json.load(urllib.request.urlopen(req,timeout=10))
def id():return str(uuid.uuid4())
results=[]
def generate(name,prompt,reference=None,conversation=None):
    r={'key':id(),'prompt':prompt,'consent':True}
    if reference:r['artifact']=reference
    if conversation:r['conversation']=conversation
    path='/api/jobs/'+r['key']
    v=call('/api/jobs',r)
    assert v['snapshot']['pending_inputs'][0]['kind']=='approval'
    assert call('/api/jobs',r)['snapshot']['id']==v['snapshot']['id']
    started=time.monotonic();a={'key':id(),'requestId':'approval','answer':{'kind':'approval','decision':'approve'}}
    v=call(path+'/answer',a)
    assert v['snapshot']['fal']['phase']=='running'
    assert call(path+'/answer',a)['snapshot']['id']==v['snapshot']['id']
    while time.monotonic()-started<21*60:
        v=call(path)
        if v['snapshot']['status'] in ['completed','failed','cancelled']:break
        time.sleep(2)
    s=v['snapshot'];assert s['status']=='completed',s
    f=s['artifacts'][0]['files'][0]
    assert f['url'].startswith('/api/local-media/') and f['mime_type']=='image/png'
    data=urllib.request.urlopen(url+f['url'],timeout=10).read();assert data[:8]==b'\x89PNG\r\n\x1a\n'
    size=list(struct.unpack('>II',data[16:24]));(evidence/(name+'.png')).write_bytes(data)
    result={'test':name,'prompt':prompt,'size':size,'wall_seconds':round(time.monotonic()-started,1),'message':s['output_text'],'bytes':len(data),'source':'Stable Diffusion v1.5 CPU local model; no fal calls'}
    results.append(result);(evidence/'results.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
    print(json.dumps(result),flush=True)
    return s,data
try:
    for _ in range(70):
        try:
            assert call('/api/config')['mode']=='local';break
        except OSError:time.sleep(.2)
    else:raise RuntimeError('Local server unavailable')
    s,first=generate('local-generation','Professional studio product photograph of a single cobalt blue ceramic coffee mug on beige tabletop, soft window lighting, minimalist composition, realistic, high detail')
    t,second=generate('local-refinement','Studio product photograph of a cobalt blue ceramic coffee mug, on warm terracotta background, soft warm light, realistic',s['artifacts'][0]['id'],s['fal']['conversation_id'])
    assert first!=second
    r={'key':id(),'prompt':'Create an image of a green mug','consent':True}
    call('/api/jobs',r)
    v=call('/api/jobs/'+r['key']+'/answer',{'key':id(),'requestId':'approval','answer':{'kind':'approval','decision':'reject'}})
    assert v['snapshot']['status']=='cancelled' and not v['snapshot']['artifacts']
    print('PASS actual image generation, image refinement, duplicate request protection and decline',flush=True)
finally:
    proc.terminate()
    try:proc.wait(timeout=5)
    except subprocess.TimeoutExpired:proc.kill()
    log.close()
