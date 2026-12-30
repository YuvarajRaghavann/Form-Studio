import { randomUUID } from 'node:crypto';
import type { Pending, Provider, Snapshot } from './core.js';
// Deterministic UI scenarios only. Never invokes fal or generates an image.
export function fixtureProvider(): Provider {
    const items = new Map<string, Snapshot>();
    const fail = new Set<string>();
    const recover = new Set<string>();
    const saved = new Set<string>();
    const countdown = new Map<string, number>();
    const approval = (): Pending => ({id:'approval',kind:'approval',status:'pending',prompt:'TEST FIXTURE: approve this simulated action? No media will be generated.',accepted_answers:['approve','reject']});
    const get = (id: string) => { const s=items.get(id); if(!s) throw new Error('Missing fixture'); return s; };
    const save = (s: Snapshot) => { items.set(s.id,s); return s; };
    const advance = (s: Snapshot, phase: string, extra: Partial<Snapshot>) => save({...s,...extra,fal:{...s.fal,phase,sequence_number:s.fal.sequence_number+1}});
    return {
        upload: async () => 'https://example.invalid/test-attachment.png',
        create: async r => {
            const id=randomUUID(); const text=typeof r.input==='string'?r.input:r.input[0].content.find(p=>p.type==='input_text')?.text??'';
            if(text.includes('User request: [recover]')) recover.add(id);
            if(text.includes('User request: [failure]')||text.startsWith('[failure]')) fail.add(id);
            const clarify = text.includes('User request: [clarify]')||text.startsWith('[clarify]');
            const question: Pending={id:'direction',kind:'clarification',status:'pending',prompt:'TEST FIXTURE: which direction should the visual take?',questions:[{id:'mood',text:'Choose a creative direction',multiple:false,allow_text:true,options:[{id:'editorial',label:'Clean editorial'},{id:'cinematic',label:'Cinematic and atmospheric'}]}]};
            return save({id,status:'in_progress',output_text:clarify?'TEST FIXTURE: let’s narrow the direction.':'TEST FIXTURE: review the example request.',artifacts:[],pending_inputs:[clarify?question:approval()],fal:{conversation_id:r.conversation??randomUUID(),phase:'waiting_for_input',sequence_number:1}});
        },
        retrieve: async id => {
            const s=get(id); const n=countdown.get(id);
            if(n===undefined) return s;
            if(n>1){countdown.set(id,n-1);return s;}
            countdown.delete(id);
            if(fail.has(id))return advance(s,'finished',{status:'failed',output_text:'TEST FIXTURE: simulated provider failure. No credits were used.'});
            return advance(s,'finished',{status:'completed',output_text:'TEST FIXTURE: static sample image, not generated media.',artifacts:[{id:`fixture-artifact-${id}`,media_type:'image',files:[{role:'output',url:'https://example.invalid/fixture.png',mime_type:'image/png'}]}]});
        },
        answer: async (id,_rid,a) => {
            const s=get(id);
            if(a.kind==='answers')return advance(s,'waiting_for_input',{output_text:'TEST FIXTURE: direction received. Review the example request.',pending_inputs:[approval()]});
            if(a.decision==='reject')return advance(s,'finished',{status:'completed',output_text:'TEST FIXTURE: declined.',pending_inputs:[],artifacts:[]});
            if(recover.has(id) && !saved.has(id)) {
                saved.add(id);
                const waiting=advance(s,'waiting_for_input',{output_text:'TEST FIXTURE: answer saved, resume failed. Retry the same answer.',pending_inputs:[]});
                return save({...waiting,fal:{...waiting.fal,pending_submission:true}});
            }
            countdown.set(id,2);
            const running=advance(s,'running',{output_text:'TEST FIXTURE: simulating a generation task.',pending_inputs:[]});
            return save({...running,fal:{...running.fal,pending_submission:undefined}});
        }
    };
}
