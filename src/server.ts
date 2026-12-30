import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, timingSafeEqual, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { parseRequest, buildRequest, imageBlob, validateAnswer, publicSnapshot, terminal, validKey, InputError, type Snapshot, type Provider } from './core.js';
import { liveProvider } from './provider.js';
import { fixtureProvider } from './fixture.js';
import { localProvider, localMediaFile, modelName, type LocalProfile } from './local-provider.js';
import { firebaseSettings, createFirebaseAuthenticator, FirebaseAccessError } from './firebase-access.js';
const selections = [process.env.TEST_FIXTURE, process.env.LIVE_ENABLED, process.env.LOCAL_ENABLED].filter(v => v === 'true').length;
if(selections>1) throw new Error('Choose exactly one provider mode: fixture, fal live or local.');
const mode = process.env.TEST_FIXTURE === 'true' ? 'fixture' : process.env.LIVE_ENABLED === 'true' ? 'live' : process.env.LOCAL_ENABLED === 'true' ? 'local' : 'preview';
const localRoot = resolve(process.env.LOCAL_OUTPUT_DIR ?? '.local-output');
const localProfile = (process.env.LOCAL_SD_PROFILE ?? 'sd15') as LocalProfile;
const localThreads = Number(process.env.LOCAL_SD_THREADS ?? 4), localSteps = Number(process.env.LOCAL_SD_STEPS ?? (localProfile==='realistic'?24:16));
const localTimeout = Number(process.env.LOCAL_SD_TIMEOUT_MINUTES ?? 40);
if(mode==='local' && (!['sd15','realistic'].includes(localProfile) || !process.env.LOCAL_SD_CLI || !process.env.LOCAL_SD_MODEL || !Number.isInteger(localThreads) || localThreads<1 || localThreads>16 || !Number.isInteger(localSteps) || localSteps<4 || localSteps>40 || !Number.isInteger(localTimeout) || localTimeout<5 || localTimeout>60)) throw new Error('Set LOCAL_SD_CLI and LOCAL_SD_MODEL; use 1–16 threads, 4–40 steps and a 5–60 minute timeout.');
const password = process.env.STUDIO_PASSWORD ?? '';
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);
const remote = !['127.0.0.1', 'localhost', '::1'].includes(host);
const firebase = firebaseSettings(process.env, mode);
const firebaseAuthenticator = firebase ? await createFirebaseAuthenticator(firebase) : null;
// Public preview is provider-free; no jobs or uploaded media can be submitted.
// Every remotely bound provider mode and every live mode keep the strong password gate.
if (!firebase && (mode === 'live' || (remote && (mode !== 'preview' || password.length > 0))) && password.length < 16)
    throw new Error('Set STUDIO_PASSWORD to at least 16 characters before live or remote provider use, or to protect a remote preview.');
if (mode === 'live' && !process.env.FAL_KEY)
    throw new Error('FAL_KEY required in live mode.');
const max = Number(mode === 'fixture' ? (process.env.MAX_FIXTURE_TURNS ?? 20) : mode==='local' ? (process.env.MAX_LOCAL_TURNS ?? 10) : (process.env.MAX_LIVE_TURNS ?? 3));
if (!Number.isInteger(max) || max < 1 || max > 20)
    throw new Error('The configured turn limit must be 1–20.');
const provider: Provider | undefined = mode === 'live' ? await liveProvider() : mode === 'fixture' ? fixtureProvider() : mode==='local' ? await localProvider({cli:process.env.LOCAL_SD_CLI!,model:process.env.LOCAL_SD_MODEL!,profile:localProfile,vae:process.env.LOCAL_SD_VAE,outputDir:localRoot,threads:localThreads,steps:localSteps,timeoutMs:localTimeout*60*1000}) : undefined;
type Job = {
    key: string;
    owner: string;
    fingerprint: string;
    state: 'submitting' | 'accepted' | 'unknown';
    snapshot?: Snapshot;
    answerKeys: Map<string, {
        fingerprint: string;
        done: boolean;
        answer: ReturnType<typeof validateAnswer>;
        requestId: string;
    }>;
    busy: boolean;
};
const jobs = new Map<string, Job>();
const sessionId = randomUUID();
let submissions = 0;
const hash = (v: string) => createHash('sha256').update(v).digest('hex');
function json(res: ServerResponse, status: number, body: unknown) { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); }
async function body(req: IncomingMessage): Promise<unknown> { if (!req.headers['content-type']?.startsWith('application/json'))
    throw new InputError('JSON required.'); let size = 0; const chunks: Buffer[] = []; for await (const c of req) {
    const b = Buffer.from(c);
    size += b.length;
    if (size > 6 * 1024 * 1024)
        throw new InputError('Request too large.');
    chunks.push(b);
} try {
    return JSON.parse(Buffer.concat(chunks).toString());
}
catch {
    throw new InputError('Invalid JSON.');
} }
function view(j: Job) { return { key: j.key, state: j.state, remaining: Math.max(0, max - submissions), snapshot: j.snapshot ? publicSnapshot(j.snapshot, mode==='local') : null }; }
function authed(req: IncomingMessage) { if (!password)
    return true; const token = req.headers.authorization ?? ''; const expected = 'Basic ' + Buffer.from('studio:' + password).toString('base64'); return timingSafeEqual(Buffer.from(hash(token)), Buffer.from(hash(expected))); }
function sameOrigin(origin: string, requestHost: string | undefined) {
    try { const url = new URL(origin); return (url.protocol === 'http:' || url.protocol === 'https:') && url.host === requestHost; } catch { return false; }
}
const assets: Record<string, [
    string,
    string
]> = { '/': ['public/index.html', 'text/html; charset=utf-8'], '/style.css': ['public/style.css', 'text/css; charset=utf-8'], '/app.js': ['dist/src/app.js', 'text/javascript; charset=utf-8'], '/history.js': ['dist/src/history.js', 'text/javascript; charset=utf-8'], '/workspace.js': ['dist/src/workspace.js', 'text/javascript; charset=utf-8'], '/fixture.png': ['public/fixture.png', 'image/png'], '/firebase-browser.js': ['dist/src/firebase-browser.js', 'text/javascript; charset=utf-8'] };
createServer(async (req, res) => {
    try {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        const path = new URL(req.url ?? '/', 'http://localhost').pathname;
        const authDomain = firebase?.publicConfig.authDomain;
        res.setHeader('Content-Security-Policy', firebase
            ? `default-src 'self'; img-src 'self' https: data: blob:; style-src 'self'; script-src 'self' https://apis.google.com; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://${authDomain}; frame-src https://${authDomain} https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
            : "default-src 'self'; img-src 'self' https: data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
        let owner = 'single-user';
        if (firebase && firebaseAuthenticator) {
            res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
            if (req.method === 'GET' && path === '/api/auth-config') {
                json(res, 200, { kind: 'firebase', config: firebase.publicConfig });
                return;
            }
            // Only the generic UI and public web config may be loaded before
            // login; all job/config/provider access requires a verified token.
            if (!(req.method === 'GET' && Object.hasOwn(assets,path))) {
                owner = (await firebaseAuthenticator(req)).uid;
            }
        } else if (!authed(req)) {
            res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Form Studio"' });
            res.end('Authentication required');
            return;
        }
        if (req.method === 'GET' && path === '/api/auth-config') {
            json(res, 200, { kind: 'none' });
            return;
        }
        if (req.method === 'POST' && req.headers.origin && !sameOrigin(req.headers.origin, req.headers.host)) {
            json(res, 403, { error: 'Cross-origin request denied.' });
            return;
        }
        if (req.method === 'GET' && path === '/api/config') {
            json(res, 200, { mode, sessionId, remaining: Math.max(0, max - submissions), ...(mode==='local'?{localModel:modelName(localProfile)}:{}) });
            return;
        }
        if (req.method === 'POST' && path === '/api/jobs') {
            if (!provider) {
                json(res, 403, { error: 'Live generation is disabled. Configure the server after approving costs.' });
                return;
            }
            const r = parseRequest(await body(req));
            const fingerprint = hash(JSON.stringify(r));
            const old = jobs.get(r.key);
            if (old) {
                if (old.owner !== owner) { json(res, 404, { error: 'Task not found.' }); return; }
                if (old.fingerprint !== fingerprint)
                    throw new InputError('Request key already used for different input.');
                json(res, 200, view(old));
                return;
            }
            if (submissions >= max) {
                json(res, 429, { error: 'Turn limit reached for this server process.' });
                return;
            }
            if ([...jobs.values()].some(j => j.state !== 'accepted' || !j.snapshot || !terminal(j.snapshot))) {
                json(res, 409, { error: 'Finish the existing task before starting another.' });
                return;
            }
            const same = [...jobs.values()].filter(j => j.owner === owner && j.snapshot?.fal.conversation_id === r.conversation);
            if (r.conversation && !same.length)
                throw new InputError('Unknown conversation. Start a new chat.');
            if (r.artifact && !same.some(j => j.snapshot?.artifacts.some(a => a.id === r.artifact)))
                throw new InputError('Unknown image reference.');
            const blob = r.image ? imageBlob(r.image) : undefined;
            const j: Job = { key: r.key, owner, fingerprint, state: 'submitting', answerKeys: new Map(), busy: false };
            jobs.set(r.key, j);
            submissions++;
            try {
                const url = blob ? await provider.upload(blob) : undefined;
                j.snapshot = await provider.create(buildRequest(r, url), r.key);
                j.state = 'accepted';
            }
            catch {
                j.state = 'unknown';
            }
            json(res, j.state === 'unknown' ? 502 : 200, view(j));
            return;
        }
        const match = /^\/api\/jobs\/([a-f0-9-]{36})(\/answer)?$/i.exec(path);
        if (match && provider) {
            const j = jobs.get(match[1]!);
            if (!j || j.owner !== owner) {
                json(res, 404, { error: mode==='local'?'Task not found in this local server process. Open a new local chat after checking the terminal.':'Task not found in this server process. Check fal history before starting again.' });
                return;
            }
            if (req.method === 'GET' && !match[2]) {
                if (j.snapshot && !terminal(j.snapshot) && !j.snapshot.fal.pending_submission && !j.busy) {
                    j.busy = true;
                    try {
                        j.snapshot = await provider.retrieve(j.snapshot.id);
                        // If a lost acknowledgement is reconciled by observation, mark the saved command settled.
                        if (!j.snapshot.fal.pending_submission) {
                            for (const a of j.answerKeys.values()) {
                                if (terminal(j.snapshot) || !j.snapshot.pending_inputs.some(p => p.id === a.requestId)) a.done = true;
                            }
                        }
                    }
                    finally {
                        j.busy = false;
                    }
                }
                json(res, 200, view(j));
                return;
            }
            if (req.method === 'POST' && match[2]) {
                const raw = await body(req) as Record<string, unknown>;
                if (!j.snapshot || !validKey(raw?.key) || typeof raw.requestId !== 'string')
                    throw new InputError('Invalid answer request.');
                const key = raw.key;
                const fingerprint = hash(JSON.stringify(raw));
                const previous = j.answerKeys.get(key);
                if (previous && previous.fingerprint !== fingerprint)
                    throw new InputError('Answer key reused.');
                if (previous?.done) {
                    json(res, 200, view(j));
                    return;
                }
                // An approval/answer command must keep its original key even across tabs.
                const priorForInput = [...j.answerKeys.entries()].find(([, a]) => a.requestId === raw.requestId);
                if (priorForInput && priorForInput[0] !== key) {
                    json(res, 409, { error: 'This input already has a saved answer. Recheck the task; only the original answer key may be retried.' });
                    return;
                }
                const unresolved = [...j.answerKeys.entries()].find(([, a]) => !a.done);
                if ((unresolved && unresolved[0] !== key) || (j.snapshot.fal.pending_submission && !previous)) {
                    json(res, 409, { error: 'Resolve the saved answer before answering another input.' });
                    return;
                }
                if (terminal(j.snapshot)) {
                    if (previous) json(res, 200, view(j));
                    else json(res, 409, { error: 'Task is already finished.' });
                    return;
                }
                if (j.busy) {
                    json(res, 409, { error: 'Task is busy. Recheck before retrying.' });
                    return;
                }
                const p = j.snapshot.pending_inputs.find(x => x.id === raw.requestId && x.status === 'pending');
                if (!p && !previous)
                    throw new InputError('This question is no longer pending. Refresh status.');
                const answer = previous?.answer ?? validateAnswer(p!, raw.answer);
                const requestId = previous?.requestId ?? p!.id;
                j.answerKeys.set(key, { fingerprint, done: false, answer, requestId });
                j.busy = true;
                try {
                    j.snapshot = await provider.answer(j.snapshot.id, requestId, answer, key);
                    j.answerKeys.set(key, { fingerprint, done: !j.snapshot.fal.pending_submission, answer, requestId });
                }
                finally {
                    j.busy = false;
                }
                json(res, 200, view(j));
                return;
            }
        }
        if(req.method==='GET' && mode==='local') {
            const file = localMediaFile(localRoot,path);
            if(file){
                try { const data = await readFile(file); res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'private, no-store','Content-Disposition':'inline'}); res.end(data); }
                catch { json(res,404,{error:'Local image unavailable.'}); }
                return;
            }
        }
        if (req.method === 'GET' && Object.hasOwn(assets,path)) {
            const [file, type] = assets[path]!;
            const data = await readFile(resolve(file));
            res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
            res.end(data);
            return;
        }
        json(res, 404, { error: 'Not found.' });
    }
    catch (e) {
        if (e instanceof FirebaseAccessError)
            json(res, e.status, { error: e.message });
        else if (e instanceof InputError)
            json(res, 400, { error: e.message });
        else {
            console.error('Request failed:', e instanceof Error ? e.name : 'Unknown');
            json(res, 502, { error: 'Provider or network error. Recheck the existing task instead of submitting again.' });
        }
    }
}).listen(port, host, () => console.log(`Form Studio ${mode} at http://${host}:${port}`));
