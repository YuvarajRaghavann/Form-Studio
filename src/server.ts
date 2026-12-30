import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, timingSafeEqual, randomUUID, randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { parseRequest, buildRequest, imageBlob, validateAnswer, publicSnapshot, terminal, validKey, InputError, type Snapshot, type Provider } from './core.js';
import { liveProvider } from './provider.js';
import { fixtureProvider } from './fixture.js';
import { localProvider, localMediaFile, modelName, type LocalProfile } from './local-provider.js';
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
// Public preview is provider-free; no jobs or uploaded media can be submitted.
// Every remotely bound provider mode and every live mode keep the strong password gate.
if ((mode === 'live' || (remote && (mode !== 'preview' || password.length > 0))) && password.length < 16)
    throw new Error('Set STUDIO_PASSWORD to at least 16 characters before live or remote provider use, or to protect a remote preview.');
if (mode === 'live' && !process.env.FAL_KEY)
    throw new Error('FAL_KEY required in live mode.');
const max = Number(mode === 'fixture' ? (process.env.MAX_FIXTURE_TURNS ?? 20) : mode==='local' ? (process.env.MAX_LOCAL_TURNS ?? 10) : (process.env.MAX_LIVE_TURNS ?? 3));
if (!Number.isInteger(max) || max < 1 || max > 20)
    throw new Error('The configured turn limit must be 1–20.');
const provider: Provider | undefined = mode === 'live' ? await liveProvider() : mode === 'fixture' ? fixtureProvider() : mode==='local' ? await localProvider({cli:process.env.LOCAL_SD_CLI!,model:process.env.LOCAL_SD_MODEL!,profile:localProfile,vae:process.env.LOCAL_SD_VAE,outputDir:localRoot,threads:localThreads,steps:localSteps,timeoutMs:localTimeout*60*1000}) : undefined;
type Job = {
    key: string;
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
// Single reviewer account. Session tokens never enter the page or browser storage.
const cookieName = remote ? '__Host-form_session' : 'form_session';
const sessionTtl = 2 * 60 * 60 * 1000;
const sessions = new Map<string, number>();
const maximumSessions = 64;
const failures: number[] = [];
const loginWindow = 60_000;
const maxFailures = 8;
function equal(a: string, b: string) { return timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b))); }
function basicAuth(req: IncomingMessage) {
    const header = req.headers.authorization;
    return typeof header === 'string' && equal(header, 'Basic ' + Buffer.from('studio:' + password).toString('base64'));
}
function cookieToken(req: IncomingMessage) {
    const matches = (req.headers.cookie ?? '').split(';').map(value => value.trim()).filter(value => value.startsWith(cookieName+'='));
    const token = matches.length === 1 ? matches[0]!.slice(cookieName.length+1) : '';
    return /^[a-f0-9]{64}$/.test(token) ? token : undefined;
}
function sessionAuth(req: IncomingMessage) {
    const token = cookieToken(req);
    if (!token) return false;
    const id = hash(token), expiry = sessions.get(id);
    if (!expiry || expiry <= Date.now()) { sessions.delete(id); return false; }
    return true;
}
function issueCookie(res: ServerResponse, token: string, maxAge: number) {
    res.setHeader('Set-Cookie', cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(remote?'; Secure':''));
}
function createSession(req: IncomingMessage, res: ServerResponse) {
    const previous = cookieToken(req);
    if (previous) sessions.delete(hash(previous));
    for (const [id, expiry] of sessions) if (expiry <= Date.now()) sessions.delete(id);
    while (sessions.size >= maximumSessions) sessions.delete(sessions.keys().next().value!);
    const token = randomBytes(32).toString('hex');
    sessions.set(hash(token), Date.now()+sessionTtl);
    issueCookie(res, token, sessionTtl/1000);
}
function throttled() {
    while (failures[0] !== undefined && failures[0] <= Date.now()-loginWindow) failures.shift();
    return failures.length >= maxFailures;
}
function markFailure() { if (!throttled()) failures.push(Date.now()); }
function sameOrigin(origin: string, requestHost: string | undefined) {
    try { const url = new URL(origin); return (url.protocol === 'http:' || url.protocol === 'https:') && url.host === requestHost; } catch { return false; }
}
function sameBrowserOrigin(req: IncomingMessage) {
    const origin = req.headers.origin;
    if (!origin || !sameOrigin(origin, req.headers.host)) return false;
    return new URL(origin).protocol === (remote ? 'https:' : 'http:');
}
function redirectHome(res: ServerResponse) {
    res.writeHead(303, {Location:'/', 'Cache-Control':'no-store'}); res.end();
}
async function loginPage(res: ServerResponse, status = 200, message = '') {
    const page = await readFile(resolve('public/login.html'),'utf8');
    res.writeHead(status, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    res.end(page.replace('<!--LOGIN_ERROR-->', message ? '<p class="login-error" role="alert">'+message+'</p>' : ''));
}
async function loginFields(req: IncomingMessage) {
    if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/x-www-form-urlencoded')
        throw new InputError('Invalid sign-in request.');
    let size = 0; const chunks: Buffer[] = [];
    for await (const chunk of req) {
        const data = Buffer.from(chunk); size += data.length;
        if (size > 4096) throw new InputError('Invalid sign-in request.');
        chunks.push(data);
    }
    const fields = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    if (fields.getAll('username').length!==1 || fields.getAll('password').length!==1) throw new InputError('Invalid sign-in request.');
    return {username:fields.get('username') ?? '', password:fields.get('password') ?? ''};
}
const assets: Record<string, [
    string,
    string
]> = { '/': ['public/index.html', 'text/html; charset=utf-8'], '/style.css': ['public/style.css', 'text/css; charset=utf-8'], '/app.js': ['dist/src/app.js', 'text/javascript; charset=utf-8'], '/history.js': ['dist/src/history.js', 'text/javascript; charset=utf-8'], '/workspace.js': ['dist/src/workspace.js', 'text/javascript; charset=utf-8'], '/fixture.png': ['public/fixture.png', 'image/png'] };
createServer(async (req, res) => {
    try {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        // Same-origin forms must send a usable Origin; cross-origin referrers remain suppressed.
        res.setHeader('Referrer-Policy', 'same-origin');
        res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' https: data: blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
        const path = new URL(req.url ?? '/', 'http://localhost').pathname;
        res.setHeader('Cache-Control','no-store');
        if (password && req.method==='GET' && path==='/login.css') {
            res.writeHead(200, {'Content-Type':'text/css; charset=utf-8'});
            res.end(await readFile(resolve('public/login.css')));
            return;
        }
        if (password && req.method==='POST' && path==='/login') {
            if (!sameBrowserOrigin(req)) { json(res,403,{error:'Cross-origin sign-in denied.'}); return; }
            if (throttled()) { res.setHeader('Retry-After','60'); await loginPage(res,429,'Too many attempts. Please wait a minute and try again.'); return; }
            const fields = await loginFields(req);
            const usernameMatches = equal(fields.username,'studio'), passwordMatches = equal(fields.password,password);
            if (!usernameMatches || !passwordMatches) { markFailure(); await loginPage(res,401,'Invalid login ID or password. Please try again.'); return; }
            failures.length=0;
            createSession(req,res); redirectHome(res); return;
        }
        const signedIn = password ? sessionAuth(req) : false;
        let authorized = !password || signedIn;
        if (!authorized && req.headers.authorization) {
            if (throttled()) { res.setHeader('Retry-After','60'); json(res,429,{error:'Too many attempts. Try again shortly.'}); return; }
            authorized = basicAuth(req);
            if (!authorized) markFailure();
        }
        if (!authorized) {
            // Browser navigation gets a branded form, not a native Basic dialog.
            // CLI/API clients retain the established Basic challenge.
            if (req.method==='GET' && (path==='/' || path==='/login') &&
                (path==='/login' || req.headers.accept?.includes('text/html') || req.headers['sec-fetch-mode']==='navigate')) {
                await loginPage(res); return;
            }
            if (!req.headers['sec-fetch-mode']) res.setHeader('WWW-Authenticate','Basic realm="Form Studio"');
            json(res,401,{error:'Authentication required.'}); return;
        }
        if (req.method === 'POST' && (signedIn ? !sameBrowserOrigin(req) : (req.headers.origin && !sameOrigin(req.headers.origin,req.headers.host)))) {
            json(res,403,{error:'Cross-origin request denied.'}); return;
        }
        if (password && req.method==='POST' && path==='/logout') {
            if (!sameBrowserOrigin(req)) { json(res,403,{error:'Cross-origin sign-out denied.'}); return; }
            const token = cookieToken(req);
            if (token) sessions.delete(hash(token));
            issueCookie(res,'',0); redirectHome(res); return;
        }
        if (password && path==='/login' && req.method==='GET') { redirectHome(res); return; }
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
            const same = [...jobs.values()].filter(j => j.snapshot?.fal.conversation_id === r.conversation);
            if (r.conversation && !same.length)
                throw new InputError('Unknown conversation. Start a new chat.');
            if (r.artifact && !same.some(j => j.snapshot?.artifacts.some(a => a.id === r.artifact)))
                throw new InputError('Unknown image reference.');
            const blob = r.image ? imageBlob(r.image) : undefined;
            const j: Job = { key: r.key, fingerprint, state: 'submitting', answerKeys: new Map(), busy: false };
            jobs.set(r.key, j);
            submissions++;
            try {
                const url = blob ? await provider.upload(blob) : undefined;
                j.snapshot = await provider.create(buildRequest(r, url, mode==='live'), r.key);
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
            if (!j) {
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
        if (req.method === 'GET' && assets[path]) {
            const [file, type] = assets[path];
            const data = await readFile(resolve(file));
            res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
            if(path==='/' && signedIn) {
                res.end(data.toString('utf8').replace('<!--REVIEWER_LOGOUT-->', '<form class="reviewer-logout" method="post" action="/logout"><button class="secondary" type="submit">Sign out</button></form>'));
            } else res.end(data);
            return;
        }
        json(res, 404, { error: 'Not found.' });
    }
    catch (e) {
        if (e instanceof InputError)
            json(res, 400, { error: e.message });
        else {
            console.error('Request failed:', e instanceof Error ? e.name : 'Unknown');
            json(res, 502, { error: 'Provider or network error. Recheck the existing task instead of submitting again.' });
        }
    }
}).listen(port, host, () => console.log(`Form Studio ${mode} at http://${host}:${port}`));
