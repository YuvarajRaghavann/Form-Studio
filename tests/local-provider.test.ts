import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { localDimensions, localMediaFile, localPromptParts, modelName } from '../src/local-provider.js';
import { publicSnapshot, type Snapshot } from '../src/core.js';
import { join } from 'node:path';

test('local image dimensions honor explicit aspect preference with bounded output',()=>{
    assert.deepEqual(localDimensions('A mug'),[512,512]);
    assert.deepEqual(localDimensions('A mug\nAspect ratio preference: portrait 9:16.'),[320,576]);
    assert.deepEqual(localDimensions('A mug\nAspect ratio preference: landscape 16:9.'),[576,320]);
    assert.deepEqual(localDimensions('A mug\nAspect ratio preference: portrait 4:5.'),[448,576]);
});
test('local media access only accepts generated-file IDs, never arbitrary paths',()=>{
    const id='a522cc25-5a1b-433a-9f43-8a6fe3321b43';
    assert.equal(localMediaFile('/tmp/local','/api/local-media/'+id+'.png'),join('/tmp/local',id+'.png'));
    for(const f of ['../../.env','/api/local-media/../../.env','/api/local-media/a.png','/api/local-media/'+id+'.txt','https://example.org/image.png'])assert.equal(localMediaFile('/tmp/local',f),undefined);
});
test('local relative media only escapes snapshot filter in explicit local mode',()=>{
    const s:Snapshot={id:'t',status:'completed',output_text:'',artifacts:[{id:'a',files:[{role:'output',mime_type:'image/png',url:'/api/local-media/a522cc25-5a1b-433a-9f43-8a6fe3321b43.png'},{role:'output',mime_type:'image/png',url:'/api/local-media/../../.env'}]}],pending_inputs:[],fal:{conversation_id:'c',phase:'finished',sequence_number:1}};
    assert.equal(publicSnapshot(s).artifacts[0]?.files?.length,0);
    assert.equal(publicSnapshot(s,true).artifacts[0]?.files?.length,1);
});

test('local model label and explicit negative prompt are distinct',()=>{
    assert.equal(modelName('realistic'),'Realistic Vision v6.0 B1 (SD1.5)');
    const p=localPromptParts('A blue cup\nAvoid: spoon, clutter\nVisual style preference: Photorealistic.');
    assert.equal(p.prompt,'A blue cup\nVisual style preference: Photorealistic.');
    assert.ok(p.negative.includes('spoon, clutter'));
});
