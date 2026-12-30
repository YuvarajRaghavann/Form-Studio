import { randomInt, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, stat, unlink } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import type { AgentRequest, Provider, Snapshot } from './core.js';

export type LocalProfile = 'sd15' | 'realistic';
export type LocalOptions = { cli: string; model: string; vae?: string; profile?: LocalProfile; outputDir: string; threads: number; steps: number; timeoutMs: number };
export const modelName = (profile: LocalProfile = 'sd15') => profile==='realistic' ? 'Realistic Vision v6.0 B1 (SD1.5)' : 'Stable Diffusion v1.5';
export function localPromptParts(text: string) {
    const positive: string[] = [], negative: string[] = [];
    for(const line of text.split('\n')){
        const m=/^\s*(?:negative prompt|avoid)\s*:\s*(.*)$/i.exec(line);
        if(m) { if(m[1]) negative.push(m[1]); } else positive.push(line);
    }
    return {prompt:positive.join('\n').trim(), negative:['blurry, low quality, distorted, watermark', ...negative].join(', ')};
}
const signature = Buffer.from([137,80,78,71,13,10,26,10]);
const mediaPattern = /^\/api\/local-media\/([a-f0-9-]{36})\.png$/i;

export function localDimensions(prompt: string) {
    if (/aspect ratio preference: portrait 9:16/i.test(prompt)) return [320,576] as const;
    if (/aspect ratio preference: landscape 16:9/i.test(prompt)) return [576,320] as const;
    if (/aspect ratio preference: portrait 4:5/i.test(prompt)) return [448,576] as const;
    return [512,512] as const;
}
export function localMediaFile(root: string, url: string) {
    const id = mediaPattern.exec(url)?.[1];
    return id ? join(root, id + '.png') : undefined;
}
function execute(cli: string, args: string[], timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
        const proc = spawn(cli, args, { shell: false, cwd: dirname(cli), windowsHide: true, stdio: ['ignore','ignore','pipe'] });
        let stderr = '';
        proc.stderr?.on('data', c => { stderr = (stderr + String(c)).slice(-2500); });
        const timer = setTimeout(() => { proc.kill('SIGKILL'); reject(new Error('Local inference timed out.')); }, timeoutMs);
        proc.once('error', e => { clearTimeout(timer); reject(e); });
        proc.once('close', code => { clearTimeout(timer); if (code === 0) resolve(); else reject(new Error('Local inference failed (exit '+code+'). '+stderr)); });
    });
}
export async function localProvider(o: LocalOptions): Promise<Provider> {
    const cli = resolve(o.cli), model = resolve(o.model), root = resolve(o.outputDir), profile=o.profile??'sd15', label=modelName(profile);
    const vae = o.vae ? resolve(o.vae) : undefined;
    if(profile==='realistic' && (!vae || !(await stat(vae)).isFile())) throw new Error('Realistic Vision needs the configured local VAE file.');
    if (!(await stat(cli)).isFile() || !(await stat(model)).isFile()) throw new Error('Local model or executable is unavailable.');
    await mkdir(root, { recursive: true });
    const privateDir = join(root, 'working');
    await mkdir(privateDir, { recursive: true });
    const items = new Map<string, Snapshot>();
    const jobs = new Map<string, { prompt: string; negative: string; ref?: string; seed: number; width: number; height: number }>();
    const uploads = new Map<string, string>();
    const artifacts = new Map<string, string>();
    const answers = new Map<string, Snapshot>();
    const get = (id: string) => { const s = items.get(id); if (!s) throw new Error('Missing local task.'); return s; };
    const save = (s: Snapshot) => { items.set(s.id, s); return s; };
    const update = (s: Snapshot, phase: string, changes: Partial<Snapshot>) => save({...s,...changes,fal:{...s.fal,phase,sequence_number:s.fal.sequence_number+1}});
    async function generate(id: string) {
        const j = jobs.get(id)!;
        const output = join(root, id + '.png'), promptFile = join(privateDir, id + '.txt');
        const started = Date.now();
        const args = ['-m', model, '--prompt-file', promptFile, '-n', j.negative, '-o', output, '-W', String(j.width), '-H', String(j.height), '--steps', String(o.steps), '-t', String(o.threads), '-s', String(j.seed), '--backend', 'cpu', '--mmap', '--type', 'q8_0', '--sampling-method',profile==='realistic'?'dpm++2m':'euler'];
        if(profile==='realistic') args.push('--scheduler','karras','--cfg-scale','6.5');
        if(vae) args.push('--vae',vae);
        if (j.ref) args.push('-i', j.ref, '--strength','0.65');
        try {
            await writeFile(promptFile, j.prompt, { mode: 0o600 });
            await execute(cli, args, o.timeoutMs);
            const bytes = await readFile(output);
            if (bytes.length < 100 || !bytes.subarray(0,8).equals(signature) || bytes.toString('ascii',12,16)!=='IHDR') throw new Error('Local inference did not return a valid PNG.');
            const actualWidth=bytes.readUInt32BE(16), actualHeight=bytes.readUInt32BE(20);
            if(!actualWidth||!actualHeight||actualWidth>2048||actualHeight>2048) throw new Error('Local PNG has invalid dimensions.');
            const artId = 'local-artifact-' + id;
            artifacts.set(artId, output);
            const elapsed = Math.round((Date.now()-started)/1000);
            update(get(id),'finished',{status:'completed',output_text:`Generated locally using ${label} · ${actualWidth} × ${actualHeight} · seed ${j.seed} · ${elapsed}s inference. No fal API call or cloud credits.`,artifacts:[{id:artId,media_type:'image',files:[{role:'output',url:'/api/local-media/'+id+'.png',mime_type:'image/png'}]}],pending_inputs:[]});
        } catch (e) {
            console.error('Local inference failed:', e instanceof Error ? e.message : String(e));
            await unlink(output).catch(()=>undefined);
            update(get(id),'finished',{status:'failed',output_text:'Local image generation failed. Check the model, available RAM, and server terminal. No fal credits were used. You can prepare a new request.',pending_inputs:[]});
        } finally {
            await unlink(promptFile).catch(()=>undefined);
            if(j.ref && j.ref.startsWith(privateDir+sep)) await unlink(j.ref).catch(()=>undefined);
        }
    }
    return {
        upload: async blob => {
            const id = randomUUID();
            const ext = blob.type==='image/png' ? '.png' : blob.type==='image/jpeg' ? '.jpg' : '.webp';
            const file = join(privateDir,id+ext);
            await writeFile(file,Buffer.from(await blob.arrayBuffer()),{mode:0o600});
            uploads.set(id,file); return 'local-upload:'+id;
        },
        create: async (request: AgentRequest) => {
            const id = randomUUID();
            const content = typeof request.input==='string' ? [{type:'input_text' as const,text:request.input}] : request.input[0].content;
            const text=content.find(p=>p.type==='input_text')?.text??'';
            const prompt=text.includes('User request: ')? text.slice(text.indexOf('User request: ')+14):text;
            const input = content.find(p=>p.type==='input_image');
            const artifact = content.find(p=>p.type==='fal.input_artifact');
            const upload = input ? uploads.get(input.image_url.replace(/^local-upload:/,'')) : undefined;
            const ref = artifact ? artifacts.get(artifact.artifact_id) : upload;
            const [width,height]=localDimensions(prompt);
            const base: Snapshot={id,status:'in_progress',output_text:'LOCAL MODEL · independent text-to-image / image-to-image fallback. The fal Agent SDK is not used in this mode.',artifacts:[],pending_inputs:[],fal:{conversation_id:request.conversation??randomUUID(),phase:'waiting_for_input',sequence_number:1}};
            if ((input||artifact)&&!ref) return save({...base,status:'failed',output_text:'This image reference is unavailable. Attach an image or start a new chat.',fal:{...base.fal,phase:'finished'}});
            if (/^\s*(?:please\s+)?(?:generate|create|make|produce|render)\s+(?:me\s+)?(?:an?\s+)?(?:\d+[- ]second\s+)?(?:video|animation|audio)\b/i.test(prompt)) {
                if(upload) await unlink(upload).catch(()=>undefined);
                return save({...base,status:'failed',output_text:'Local mode supports still images only. Video, animation and audio are not supported.',fal:{...base.fal,phase:'finished'}});
            }
            const parts=localPromptParts(prompt);
            if(!parts.prompt) return save({...base,status:'failed',output_text:'Describe the image you want to generate, not just the negative prompt.',fal:{...base.fal,phase:'finished'}});
            jobs.set(id,{prompt:parts.prompt,negative:parts.negative,ref,seed:randomInt(1,2147483647),width,height});
            base.pending_inputs=[{id:'approval',kind:'approval',status:'pending',prompt:`Render one image at approximately ${width} × ${height}${ref?' using the supplied reference':''} with ${label}? CPU generation may take several minutes. No external API or credits.`,accepted_answers:['approve','reject']}];
            return save(base);
        },
        retrieve: async id => get(id),
        answer: async (id, requestId, answer, key) => {
            const old = answers.get(key); if(old) return get(old.id);
            const s = get(id);
            if(requestId!=='approval'||answer.kind!=='approval'||!s.pending_inputs.some(p=>p.id===requestId)) return s;
            if(answer.decision==='reject'){
                const j=jobs.get(id);
                if(j?.ref && j.ref.startsWith(privateDir+sep)) await unlink(j.ref).catch(()=>undefined);
                const done=update(s,'finished',{status:'cancelled',output_text:'Generation declined. No model call was made.',pending_inputs:[]});
                answers.set(key,done); return done;
            }
            const running=update(s,'running',{output_text:`Local ${label} is rendering on CPU. Leave the server running; no credits are being used.`,pending_inputs:[]});
            answers.set(key,running); void generate(id); return running;
        }
    };
}
