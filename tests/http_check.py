"""Real local HTTP checks with a fake provider. No fal calls. Run after build."""
import os, subprocess, time, urllib.request, urllib.error, json, uuid

def call(port,path,data=None,expected=200,headers=None):
    url=f'http://127.0.0.1:{port}'+path
    req=urllib.request.Request(url,data=None if data is None else json.dumps(data).encode(),headers={'Content-Type':'application/json',**(headers or {})})
    try: res=urllib.request.urlopen(req,timeout=5)
    except urllib.error.HTTPError as e: res=e
    with res:
        assert res.status==expected,(res.status,expected,res.read()); return json.load(res)

def start(port,fixture,password=''):
    env={**os.environ,'HOST':'127.0.0.1','PORT':str(port),'TEST_FIXTURE':str(fixture).lower(),'LIVE_ENABLED':'false','STUDIO_PASSWORD':password,'MAX_LIVE_TURNS':'3','MAX_FIXTURE_TURNS':'3'}
    proc=subprocess.Popen(['node','dist/src/server.js'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    for _ in range(30):
        try:
            if password:
                import base64
                token=base64.b64encode(('studio:'+password).encode()).decode()
                call(port,'/api/config',headers={'Authorization':'Basic '+token})
            else: call(port,'/api/config')
            return proc
        except OSError:time.sleep(.1)
    proc.terminate();raise RuntimeError('Startup failed')

def payload(**kw):return {'key':str(uuid.uuid4()),'prompt':'Create one image','consent':True,**kw}
preview=start(39172,False); fixture=start(39173,True); scenarios=start(39174,True); recovery=start(39175,True); protected=start(39176,True,'fixture-test-password-only')
try:
    assert call(39172,'/api/config')['mode']=='preview';call(39172,'/api/jobs',payload(),403); print('PASS preview blocks provider calls')
    config=call(39173,'/api/config');assert config['mode']=='fixture';assert config['sessionId']==call(39173,'/api/config')['sessionId'];assert config['sessionId']!=call(39172,'/api/config')['sessionId'];
    with urllib.request.urlopen('http://127.0.0.1:39173/fixture.png',timeout=5) as res: assert res.headers['Content-Type']=='image/png' and res.read(8)==b'\x89PNG\r\n\x1a\n'
    with urllib.request.urlopen('http://127.0.0.1:39173/history.js',timeout=5) as res: assert 'makeChat' in res.read().decode()
    print('PASS server session identity, history module and static fixture asset')
    call(39173,'/api/jobs',payload(prompt=''),400);call(39173,'/api/jobs',payload(consent=False),400); print('PASS invalid prompt and missing consent rejected')
    r=payload();a=call(39173,'/api/jobs',r);b=call(39173,'/api/jobs',r);assert a['snapshot']['id']==b['snapshot']['id'];call(39173,'/api/jobs',{**r,'prompt':'changed'},400);call(39173,'/api/jobs',payload(),409);print('PASS deduplication and concurrent turn guard')
    path='/api/jobs/'+r['key'];assert call(39173,path)['snapshot']['fal']['phase']=='waiting_for_input';bad={'key':str(uuid.uuid4()),'requestId':'approval','answer':{'kind':'approval','decision':'invalid'}};call(39173,path+'/answer',bad,400)
    answer={'key':str(uuid.uuid4()),'requestId':'approval','answer':{'kind':'approval','decision':'approve'}};s=call(39173,path+'/answer',answer);assert s['snapshot']['fal']['phase']=='running';assert call(39173,path+'/answer',answer)==s;call(39173,path);s=call(39173,path);assert s['snapshot']['status']=='completed' and s['snapshot']['artifacts'][0]['files'][0]['mime_type']=='image/png';assert call(39173,path+'/answer',answer)==s;print('PASS pending approval, fixture artifact and answer idempotency')
    c=s['snapshot']['fal']['conversation_id'];call(39173,'/api/jobs',payload(conversation='foreign'),400);call(39173,'/api/jobs',payload(conversation=c,artifact='foreign'),400)
    r2=payload(conversation=c,artifact=s['snapshot']['artifacts'][0]['id'],prompt='Make it warmer');s2=call(39173,'/api/jobs',r2);assert s2['snapshot']['fal']['conversation_id']==c;d=call(39173,'/api/jobs/'+r2['key']+'/answer',{'key':str(uuid.uuid4()),'requestId':'approval','answer':{'kind':'approval','decision':'reject'}});assert d['snapshot']['artifacts']==[];print('PASS reference ownership, same conversation and decline')
    call(39173,'/api/jobs',payload(image='data:image/png;base64,YWJj'),400);r3=payload(image='data:image/png;base64,iVBORw0KGgo=');call(39173,'/api/jobs',r3);call(39173,'/api/jobs/'+r3['key']+'/answer',{'key':str(uuid.uuid4()),'requestId':'approval','answer':{'kind':'approval','decision':'reject'}});call(39173,'/api/jobs',payload(),429);print('PASS attachment validation and server turn limit')
    with urllib.request.urlopen('http://127.0.0.1:39174/workspace.js',timeout=5) as res: assert 'stageFor' in res.read().decode()
    r=payload(prompt='[clarify] Make a brand visual');path='/api/jobs/'+r['key'];s=call(39174,'/api/jobs',r);assert s['snapshot']['pending_inputs'][0]['kind']=='clarification'
    call(39174,path+'/answer',{'key':str(uuid.uuid4()),'requestId':'direction','answer':{'kind':'answers','answers':[{'question_id':'mood','selected_option_ids':['wrong']}] }},400)
    s=call(39174,path+'/answer',{'key':str(uuid.uuid4()),'requestId':'direction','answer':{'kind':'answers','answers':[{'question_id':'mood','selected_option_ids':['editorial']}]}});assert s['snapshot']['pending_inputs'][0]['kind']=='approval'
    s=call(39174,path+'/answer',{'key':str(uuid.uuid4()),'requestId':'approval','answer':{'kind':'approval','decision':'approve'}});assert s['snapshot']['fal']['phase']=='running';assert call(39174,path)['snapshot']['status']=='in_progress';assert call(39174,path)['snapshot']['status']=='completed';print('PASS clarification, answer validation, review and observed progress')
    r=payload(prompt='[failure] Make an image');path='/api/jobs/'+r['key'];call(39174,'/api/jobs',r);call(39174,path+'/answer',{'key':str(uuid.uuid4()),'requestId':'approval','answer':{'kind':'approval','decision':'approve'}});call(39174,path);s=call(39174,path);assert s['snapshot']['status']=='failed' and not s['snapshot']['artifacts'];r=payload();s=call(39174,'/api/jobs',r);assert s['snapshot']['status']=='in_progress';print('PASS failure without false media, explicit new request after terminal failure')
    r=payload(prompt='[recover] Create an image');path='/api/jobs/'+r['key'];s=call(39175,'/api/jobs',r);assert s['remaining']==2
    answer={'key':str(uuid.uuid4()),'requestId':'approval','answer':{'kind':'approval','decision':'approve'}}
    s=call(39175,path+'/answer',answer);assert s['snapshot']['fal']['pending_submission'] is True
    assert call(39175,path)==s
    call(39175,path+'/answer',{**answer,'key':str(uuid.uuid4())},409)
    call(39175,path+'/answer',{**answer,'answer':{'kind':'approval','decision':'reject'}},400)
    call(39175,'/api/jobs',payload(),409)
    s=call(39175,path+'/answer',answer);assert not s['snapshot']['fal'].get('pending_submission');assert s['snapshot']['fal']['phase']=='running'
    assert call(39175,path+'/answer',answer)==s;call(39175,path);s=call(39175,path);assert s['snapshot']['status']=='completed';assert s['remaining']==2
    call(39175,path+'/answer',{**answer,'key':str(uuid.uuid4())},409)
    print('PASS saved-answer recovery, conflicting key/decision rejected, same-key replay, turn accounting')
    call(39175,'/api/jobs',payload(),403,headers={'Origin':'https://foreign.example'})
    call(39175,'/api/jobs',payload(),403,headers={'Origin':'null'})
    assert call(39175,'/api/config')['remaining']==2
    print('PASS cross-origin and opaque-origin mutation rejected without spending a turn')
    import base64
    auth={'Authorization':'Basic '+base64.b64encode(b'studio:fixture-test-password-only').decode()}
    for path in ['/api/config','/']:
        try: urllib.request.urlopen(f'http://127.0.0.1:39176{path}',timeout=5); raise AssertionError('Unauthenticated request allowed')
        except urllib.error.HTTPError as e: assert e.code==401
    assert call(39176,'/api/config',headers=auth)['mode']=='fixture'
    print('PASS password protection for page and API')
finally:
    for p in [preview,fixture,scenarios,recovery,protected]:p.terminate();p.wait(timeout=5)
