import type { Snapshot, Pending, Answer, RequestInput } from './core.js';
import type { FirebaseBridge } from './firebase-browser.js';
// No runtime dependency on server code: the import above is erased by TypeScript.
import { makeChat, parseHistory, titleFor, isArchived, type Turn, type History } from './history.js';
import { composePrompt, matchingChats, mediaCount, stageFor, stageLabels, PROMPT_LIMIT } from './workspace.js';
type JobView = {
    key: string;
    state: Turn['state'];
    snapshot: Snapshot | null;
    remaining: number;
};
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const prompt = $<HTMLTextAreaElement>('prompt'), file = $<HTMLInputElement>('file'), send = $<HTMLButtonElement>('send'), newButton = $<HTMLButtonElement>('new'), thread = $('thread'), statusEl = $('status'), pendingEl = $('pending');
let turns: Turn[] = [];
let mode = 'preview';
let firebase: FirebaseBridge | undefined;
let localModel = 'Stable Diffusion v1.5';
let remaining = 0;
let image: string | undefined;
let attachmentName = '';
let referenceUrl: string | undefined;
const ratio = $<HTMLSelectElement>('ratio'), style = $<HTMLSelectElement>('style');
let toastTimer: number | undefined;
function toast(message: string) { const n=$('toast'); n.textContent=message; n.hidden=false; window.clearTimeout(toastTimer); toastTimer=window.setTimeout(()=>{n.hidden=true;},2500); }
async function copyText(text: string) { try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); } catch { toast('Clipboard unavailable. Select and copy the text manually.'); } }
function draftText() { return composePrompt(prompt.value,ratio.value,style.value); }
function composerState() { $('prompt-count').textContent=`${draftText().length} / ${PROMPT_LIMIT}`; $('prompt-count').classList.toggle('over-limit',draftText().length>PROMPT_LIMIT); $('compose-mode').textContent=artifact?'Refine a previous result':image?'Edit a reference image':'Describe an idea'; if(ready) send.disabled=busy||readingAttachment||archived()||locked()||mode==='preview'||remaining===0||!prompt.value.trim()||draftText().length>PROMPT_LIMIT; }
function reusePrompt(text: string) { prompt.value=text; ratio.value=style.value=''; composerState(); prompt.focus(); }
function previewMedia(url:string, caption:string) { const d=$<HTMLDialogElement>('image-dialog'); $<HTMLImageElement>('full-image').src=url; const a=$<HTMLAnchorElement>('dialog-save'); a.href=url; a.textContent=mode==='fixture'?'Download sample':mode==='local'?'Download image':'Open / save'; if(mode==='fixture')a.download='form-studio-fixture.png'; else if(mode==='local')a.download='form-local-image.png'; else a.removeAttribute('download'); $('preview-caption').textContent=caption; if(!d.open)d.showModal(); }
let artifact: string | undefined;
let busy = false;
let timer: number | undefined;
let error = '';
let saved = true;
let session = '';
let history: History = { selected: '', chats: [] };
let attachmentVersion = 0;
let readingAttachment = false;
let ready = false;
const current = () => history.chats.find(c => c.id === history.selected);
const archived = () => { const c = current(); return !!c && isArchived(c, session); };
function historyKey() { return 'form-studio-v2-' + mode + (firebase?.uid ? ':google:' + firebase.uid : ''); }
function restore() {
    try { history = parseHistory(localStorage.getItem(historyKey()), firebase?.uid ? null : localStorage.getItem('form-studio-v1-' + mode), crypto.randomUUID(), session, Date.now()); }
    catch { history = parseHistory(null, null, crypto.randomUUID(), session, Date.now()); saved = false; }
    turns = current()?.turns ?? [];
}
function persist() {
    try { localStorage.setItem(historyKey(), JSON.stringify(history)); saved = true; }
    catch { saved = false; }
}
const active = () => turns.at(-1);
const finished = (s: Snapshot | undefined) => !!s && ['completed', 'failed', 'incomplete', 'cancelled'].includes(s.status);
const locked = () => !archived() && !!active() && !finished(active()?.snapshot);
function clearDraft() {
    attachmentVersion++; readingAttachment = false; prompt.value = ''; ratio.value=style.value=''; image = undefined; artifact = undefined; referenceUrl=undefined; attachmentName = ''; file.value = ''; setAttachment(); composerState();
}
function selectChat(id: string) {
    if (busy || locked() || !ready) return;
    window.clearTimeout(timer);
    const chat = history.chats.find(c => c.id === id);
    if (!chat) return;
    history.selected = id; turns = chat.turns; error = ''; clearDraft(); persist(); render();
    if (window.matchMedia('(max-width: 900px)').matches) setSidebar(false);
}
function createChat() {
    if (busy || locked() || !ready) return;
    const c = current();
    if (c && !c.turns.length) { c.session = session; clearDraft(); error = ''; persist(); render(); if (window.matchMedia('(max-width: 900px)').matches) setSidebar(false); return; }
    const chat = makeChat(crypto.randomUUID(), session, Date.now());
    history.chats.unshift(chat); selectChat(chat.id);
}
function renderHistory() {
    const list = $('chat-list'); list.replaceChildren();
    const matches=matchingChats(history.chats,$<HTMLInputElement>('search-chats').value); $('chat-count').textContent=String(matches.length); if(!matches.length)list.append(el('p','No matching conversations.','tiny'));
    for (const chat of matches) {
        const row = el('div', '', 'chat-row');
        const open = button(chat.title, () => selectChat(chat.id), 'chat-open');
        open.append(el('span',`${chat.turns.length} ${chat.turns.length===1?'turn':'turns'} · ${mediaCount(chat)} images`, 'chat-meta'));
        open.setAttribute('aria-label',chat.title); open.title = chat.title; open.disabled = busy || locked();
        if (chat.id === history.selected) { row.classList.add('selected'); open.setAttribute('aria-current','true'); }
        if (isArchived(chat, session)) open.title += ' (read-only after restart)';
        const rename = button('✎', () => { const name = window.prompt('Rename conversation', chat.title)?.trim(); if (name) { chat.title = name.slice(0, 80); persist(); render(); } }, 'chat-icon');
        rename.setAttribute('aria-label', 'Rename ' + chat.title);
        const remove = button('×', () => { if (!confirm(mode==='local'?'Delete this conversation from this browser? Saved image files remain on disk.':'Delete this local conversation? This does not delete anything from fal.')) return; history.chats = history.chats.filter(c => c.id !== chat.id); if (history.selected === chat.id) { const next = history.chats[0] ?? makeChat(crypto.randomUUID(), session, Date.now()); if (!history.chats.length) history.chats.push(next); turns = []; selectChat(next.id); } else { persist(); render(); } }, 'chat-icon');
        remove.setAttribute('aria-label', 'Delete ' + chat.title); rename.disabled = remove.disabled = busy || locked();
        row.append(open, rename, remove); list.append(row);
    }
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') { const n = document.createElement(tag); n.textContent = text; if (cls)
    n.className = cls; return n; }
function button(text: string, cb: () => void, cls = 'secondary') { const b = el('button', text, cls); b.type = 'button'; b.onclick = cb; return b; }
class ApiError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
}
async function api<T>(url: string, data?: unknown): Promise<T> {
    const headers = new Headers(data === undefined ? {} : { 'Content-Type': 'application/json' });
    if(firebase) headers.set('Authorization', 'Bearer ' + await firebase.token());
    const r = await fetch(url, { headers, ...(data === undefined ? {} : { method:'POST', body:JSON.stringify(data) }) });
    const v = await r.json();
    if (!r.ok && !v.state) throw new ApiError(v.error ?? 'Request failed.', r.status);
    return v as T;
}
function authGate(message = '') {
    document.body.classList.add('auth-required');
    $('auth-gate').hidden=false;
    const error=$('auth-error');error.textContent=message;error.hidden=!message;
    $('switch-account').hidden=!firebase?.uid;
    $('google-signin').hidden=!!firebase?.uid;
    $<HTMLButtonElement>('google-signin').disabled=!firebase;
}
function friendlySignInError(err: unknown) {
    const code = err && typeof err==='object' && 'code' in err ? err.code : '';
    if(code==='auth/popup-closed-by-user')return 'Sign-in was cancelled. Try again when ready.';
    if(code==='auth/popup-blocked')return 'Your browser blocked Google sign-in. Allow popups or open Form Studio in Chrome or Safari.';
    if(code==='auth/unauthorized-domain')return 'This site has not yet been approved in the Firebase project.';
    return 'Google sign-in could not complete. Please try again.';
}
async function initializeAuthentication() {
    const setup=await api<{kind:'none'|'firebase';config?:{apiKey:string;authDomain:string;projectId:string;appId:string}}>('/api/auth-config');
    if(setup.kind!=='firebase')return true;
    authGate();
    if(!setup.config)throw new Error('Google sign-in is not configured.');
    const { firebaseBridge }=await import('./firebase-browser.js');
    firebase=await firebaseBridge(setup.config);
    const signIn=$<HTMLButtonElement>('google-signin'), switchAccount=$<HTMLButtonElement>('switch-account'), signOut=$<HTMLButtonElement>('account-signout');
    signIn.onclick=async()=>{signIn.disabled=true;try{await firebase!.signIn();}catch(e){authGate(friendlySignInError(e));}};
    switchAccount.onclick=signOut.onclick=async()=>{try{await firebase!.signOut();}catch{toast('Could not sign out. Try again.');}};
    if(!firebase.uid){authGate();return false;}
    firebase.watchIdentity();
    signOut.textContent=(firebase.name?.trim()[0]??'G').toUpperCase();signOut.hidden=false;
    document.body.classList.add('firebase-user');
    return true;
}
function update(t: Turn, v: JobView) { remaining = v.remaining; t.state = v.state; if (v.snapshot) { t.snapshot = v.snapshot; if(finished(v.snapshot))t.completedAt??=Date.now(); } const c=current(); if(c)c.updated=Date.now(); persist(); }
function setAttachment() {
    const box=$('attachment'); box.replaceChildren(); box.hidden=!image&&!artifact;
    if(!box.hidden){
        const url=image??referenceUrl;
        if(url){const img=el('img');img.src=url;img.alt='Image reference';box.append(img);}
        const label=el('span',attachmentName||'Previous result');label.append(el('small',artifact?' · Agent artifact':' · Image attachment','tiny'));box.append(label);
        box.append(button('Remove',()=>{attachmentVersion++;readingAttachment=false;image=artifact=referenceUrl=undefined;attachmentName='';file.value='';setAttachment();render();}));
    }
    composerState();
}
function progress(t:Turn) {
    const stage=stageFor(t);const n=el('div','','agent-progress');const head=el('div','','agent-head');head.append(el('strong',stageLabels[stage]));
    if(['submit','queued','working'].includes(stage)){const spin=el('span','','spinner');spin.setAttribute('aria-hidden','true');head.append(spin);}
    else head.append(el('span',stage==='completed'?'Complete':stage==='review'||stage==='clarify'?'Action needed':stage==='failed'?'Failed':'Check status','tiny'));
    n.append(head);
    const steps=el('div','','agent-steps');
    // Steps indicate observed lifecycle, not invented percentages or reasoning traces.
    const submitted=!!t.snapshot;
    const waiting=stage==='clarify'||stage==='review';
    const terminal=stage==='completed'||stage==='failed';
    for(const [label,state] of [['Request',submitted?'done':stage==='submit'?'current':''],['Agent',terminal?'done':stage==='working'||stage==='queued'?'current':''],['Your input',waiting?'current':''],['Result',terminal?'current':'']] as const){const step=el('span',(state==='done'?'✓ ':state==='current'?'• ':'')+label,'agent-step '+state);steps.append(step);}
    n.append(steps);if(t.completedAt&&t.startedAt)n.append(el('small',`Elapsed ${Math.max(0,Math.round((t.completedAt-t.startedAt)/1000))}s · includes your review time`,'tiny'));return n;
}
function render() {
    const t = active();
    renderHistory();
    $('chat-title').textContent=current()?.title==='New conversation'?'Creative studio':current()?.title??'Creative studio';
    $('welcome').hidden = turns.length > 0;
    $('suggestions').hidden = turns.length > 0;
    document.body.classList.toggle('new-chat', turns.length === 0);
    document.body.classList.toggle('task-locked', locked());
    prompt.placeholder = locked()?'Waiting for this request to finish…':'Describe the image you have in mind…';
    thread.replaceChildren();
    for (const item of turns) {
        const u = el('div', '', 'message user');
        u.append(el('span', 'YOU', 'role'), el('div', item.prompt));
        if (item.attachment)
            u.append(el('small', `Reference: ${item.attachment}`));
        const userActions=el('div','','message-actions'); const copy=button('Copy prompt',()=>void copyText(item.prompt)); copy.title='Copy prompt'; userActions.append(copy); const reuse=button('Reuse prompt',()=>reusePrompt(item.prompt)); reuse.title='Reuse prompt'; reuse.disabled=busy||archived()||locked(); userActions.append(reuse);u.append(userActions);
        thread.append(u);
        const s = item.snapshot;
        if (!s)
            continue;
        const a = el('div', '', 'message assistant');
        a.append(el('span', 'Form', 'role'));
        const hasMedia = s.artifacts.some(x => x.files?.length);
        // Keep the creative canvas quiet: fixture progress/approval text is already
        // represented by the controls. Preserve all real provider output.
        const showOutput = !!s.output_text && (mode !== 'fixture' || finished(s));
        if(mode==='fixture' && !showOutput && !hasMedia) continue;
        if (showOutput && !hasMedia) a.append(el('div', s.output_text));
        for (const result of s.artifacts) {
            for (const f of result.files ?? []) {
                const card=el('div','','media'), img=el('img');
                const mediaUrl=mode==='fixture'&&f.url==='https://example.invalid/fixture.png'?'/fixture.png':f.url;
                const caption=mode==='fixture'?'Static fixture image · not AI-generated':mode==='local'?localModel+' · '+f.mime_type:'Agent image · '+f.mime_type;
                const head=el('div','','media-head');head.append(el('strong',mode==='fixture'?'Sample result':'Image result'));card.append(head);
                img.alt='Agent image result';img.loading='lazy';img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','Open image preview');
                const meta=el('div',f.mime_type,'media-meta');
                img.onload=()=>{meta.textContent=`${img.naturalWidth} × ${img.naturalHeight} · ${f.mime_type}`;};
                const mediaError=el('div','','media-error');mediaError.hidden=true;mediaError.append(el('div',mode==='fixture'?'Local fixture image unavailable.':mode==='local'?'Local file unavailable. Check the server output directory.':'Image unavailable or link expired. Check fal history.'));
                mediaError.append(button('Reload image',()=>{mediaError.hidden=true;img.hidden=false;img.src='';img.src=mediaUrl;}));
                img.onerror=()=>{img.hidden=true;mediaError.hidden=false;};
                img.onclick=()=>previewMedia(mediaUrl,caption);img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();previewMedia(mediaUrl,caption);}};
                img.src=mediaUrl;
                const actions=el('div','','media-actions');const link=el('a',mode==='fixture'?'Download sample':mode==='local'?'Download image':'Open / save','secondary');link.href=mediaUrl;if(mode==='fixture')link.download='form-studio-fixture.png'; else if(mode==='local')link.download='form-local-image.png';link.target='_blank';link.rel='noopener noreferrer';
                const use=button('Refine this',()=>{attachmentVersion++;readingAttachment=false;artifact=result.id;image=undefined;referenceUrl=mediaUrl;attachmentName='Previous result';file.value='';setAttachment();render();prompt.focus();},'primary');
                use.disabled=busy||archived()||locked()||!result.id||item.snapshot?.fal.conversation_id!==active()?.snapshot?.fal.conversation_id;
                const preview=button('Preview',()=>previewMedia(mediaUrl,caption));
                actions.append(preview,link,use);card.append(img,mediaError,meta,actions);a.append(card);
            }
        }
        if (showOutput && hasMedia) a.append(el('div', s.output_text, mode==='fixture'?'tiny':''));
        if (s.status === 'completed' && !hasMedia && !s.output_text)
            a.append(el('div', mode === 'fixture' ? 'No sample image returned.' : 'No image returned.', 'tiny'));
        if(showOutput){const actions=el('div','','message-actions');const copy=button('Copy response',()=>void copyText(s.output_text));copy.title='Copy response';actions.append(copy);a.append(actions);}
        if(s.status==='completed' && item.completedAt && item.startedAt){const details=el('details','','result-detail');details.append(el('summary','Result details'),progress(item));a.append(details);}
        thread.append(a);
    }
    statusEl.replaceChildren();
    pendingEl.replaceChildren();
    if (archived()) {
        const notice = el('div', mode==='local'?'Saved local conversation · read-only after restart. Download existing images or start a new chat.':'Saved conversation · read-only after server restart. Check fal history for any unresolved live task before starting another.', 'notice');
        notice.append(button('Start new chat', createChat)); statusEl.append(notice);
    } else if (error || !saved) {
        const n = el('div', error || 'History could not be saved on this device.', 'notice error');
        if (t && !finished(t.snapshot))
            n.append(button('Recheck task', () => void poll()));
        statusEl.append(n);
    }
    else if (t && !finished(t.snapshot)) {
        const state = t.snapshot?.fal.pending_submission ? 'Your saved answer needs recovery. Do not send a new generation.' : t.state === 'unknown' ? mode==='local'?'Local task acknowledgement uncertain. Check the running server and recheck; do not create a duplicate.':'Submission could not be confirmed. Check fal history before restarting; do not create a duplicate.' : t.snapshot?.fal.phase === 'waiting_for_input' ? 'Your input is needed.' : t.snapshot?.fal.phase === 'queued' ? mode==='local'?'Queued locally.':'Queued by fal.' : t.snapshot?.fal.phase === 'running' ? mode==='local'?'Local model is rendering…':'Agent is working…' : 'Submitting request…';
        const n = el('div', '', 'notice'); n.append(progress(t));
        if(t.state==='unknown'||t.snapshot?.fal.pending_submission)n.append(el('div',state,'tiny'));
        if (t.state === 'unknown')
            n.append(button('Recheck task', () => void poll()));
        if(t.snapshot?.fal.phase!=='waiting_for_input'||t.snapshot?.fal.pending_submission||t.state==='unknown')statusEl.append(n);
    }
    else if (t?.snapshot && ['failed', 'incomplete', 'cancelled'].includes(t.snapshot.status)) {
        const n = el('div', '', 'notice error'); n.append(progress(t),el('p','Reuse the prompt to try again.'));
        n.append(button('Reuse prompt', () => reusePrompt(t.prompt)));
        statusEl.append(n);
    }
    if (!archived() && t?.snapshot && !finished(t.snapshot)) {
        if (t.snapshot.fal.pending_submission) {
            pendingEl.append(el('p', 'The provider saved an answer but could not resume. Do not start a new request.'));
            if (t.answerAttempt) pendingEl.append(button('Retry saved answer', () => void retrySaved(t)));
            else pendingEl.append(el('p',mode==='local'?'The saved local answer is unavailable. Check the local server before continuing.':'The saved answer is unavailable in this browser. Check fal history before continuing.'));
        } else if (t.answerAttempt) {
            pendingEl.append(el('p','An answer was submitted but its acknowledgement is uncertain.'),button('Recheck task',()=>void poll()),button('Retry same answer',()=>void retrySaved(t)));
        } else for (const p of t.snapshot.pending_inputs) renderPending(t, p);
    }
    $('turn-budget').textContent=mode==='preview'?'':`${remaining} new ${remaining===1?'turn':'turns'} left before restart · ${mode==='local'?'local CPU only':'not a cost cap'}`;
    composerState();
    newButton.disabled = !ready || busy || locked();
    $<HTMLButtonElement>('sidebar-new').disabled = newButton.disabled;
    prompt.disabled = !ready || archived() || locked();
    file.disabled = prompt.disabled; ratio.disabled=style.disabled=prompt.disabled;
    for(const b of pendingEl.querySelectorAll<HTMLButtonElement|HTMLInputElement>('button,input'))b.disabled=busy;
}
function renderPending(t: Turn, p: Pending) {
    const section = el('div');
    section.append(el('strong', p.kind === 'approval' ? 'Review request' : 'Choose a direction'));
    if (mode !== 'fixture') section.append(el('p', p.prompt));
    else if (p.kind === 'approval') section.append(el('p', 'Run the scripted sample? This is a test, not a generated image.'));
    if (t.answerAttempt?.requestId === p.id) {
        section.append(button('Retry the same answer', () => void answer(t, p, t.answerAttempt!.answer)));
        pendingEl.append(section);
        return;
    }
    if (p.kind === 'approval') {
        if(mode==='local') section.append(el('p','Runs on this device’s CPU. No cloud credits used.','tiny'));
        else if(mode==='live') section.append(el('p','Approval may use fal credits for one or more model runs.','tiny'));
        const actions = el('div', '', 'answer-actions');
        for (const decision of p.accepted_answers)
            actions.append(button(decision === 'approve' ? 'Approve generation' : 'Decline', () => void answer(t, p, { kind: 'approval', decision }), decision === 'approve' ? 'primary' : 'secondary'));
        section.append(actions);
    }
    else {
        const fields = p.questions.map(q => { const fs = el('fieldset', '', 'question'); fs.append(el('legend', q.text)); const choices = q.options.map(o => { const label = el('label'); const input = el('input'); input.type = q.multiple ? 'checkbox' : 'radio'; input.name = q.id; input.value = o.id; label.append(input, document.createTextNode(' ' + o.label)); fs.append(label); return input; }); const text = q.allow_text ? el('input') : undefined; if (text) {
            text.type = 'text';
            text.placeholder = 'Your answer';
            text.maxLength = 2000;
            text.setAttribute('aria-label', q.text);
            fs.append(text);
        } section.append(fs); return { q, choices, text }; });
        section.append(button('Continue', () => { const answers = fields.map(({ q, choices, text }) => ({ question_id: q.id, selected_option_ids: choices.filter(x => x.checked).map(x => x.value), ...(text?.value.trim() ? { text: text.value.trim() } : {}) })); if (answers.some(a => !a.selected_option_ids.length && !a.text)) {
            error = 'Please answer each question.';
            const n = el('div', error, 'notice error');
            statusEl.replaceChildren(n);
            return;
        } void answer(t, p, { kind: 'answers', answers }); }, 'primary'));
    }
    pendingEl.append(section);
}
async function answer(t: Turn, p: Pending, value: Answer) { if (busy || t.answerAttempt)
    return; if (mode==='live' && value.kind==='approval' && value.decision==='approve' && !confirm('Approve this potentially billable action? Confirm that your fal budget and model are acceptable.')) return; t.answerAttempt = t.answerAttempt ?? { key: crypto.randomUUID(), requestId: p.id, answer: value }; await retrySaved(t); }
async function retrySaved(t: Turn) { if (busy || !t.answerAttempt)
    return; busy = true; error = ''; const attempt = t.answerAttempt; persist(); try {
    const v = await api<JobView>(`/api/jobs/${t.key}/answer`, attempt);
    update(t, v);
    if (!t.snapshot?.fal.pending_submission)
        t.answerAttempt = undefined;
    persist();
}
catch (e) {
    error = e instanceof Error ? e.message : 'Could not send answer.';
}
finally {
    busy = false;
    render();
    schedule();
} }
function schedule() { window.clearTimeout(timer); const t = active(); if (!archived() && t && !finished(t.snapshot) && t.state !== 'unknown' && !error && (!t.snapshot || t.snapshot.fal.phase !== 'waiting_for_input') && !t.snapshot?.fal.pending_submission)
    timer = window.setTimeout(() => void poll(), 1800); }
async function poll() { const t = active(); if (!t || busy || archived())
    return; const wasFinished = finished(t.snapshot); busy = true; error = ''; try {
    update(t, await api<JobView>(`/api/jobs/${t.key}`));
    if (t.answerAttempt && !t.snapshot?.pending_inputs.some(p => p.id === t.answerAttempt?.requestId) && !t.snapshot?.fal.pending_submission) {
        t.answerAttempt = undefined;
        persist();
    }
}
catch (e) {
    error = e instanceof Error ? e.message : 'Connection lost. Recheck the task.';
}
finally {
    busy = false;
    render();
    schedule();
    if(!wasFinished && finished(t.snapshot))requestAnimationFrame(()=>thread.lastElementChild?.scrollIntoView({block:'end',behavior:'smooth'}));
} }
$('composer').addEventListener('submit', async (e) => { e.preventDefault(); if (!ready || busy || readingAttachment || archived() || locked() || mode === 'preview' || remaining===0 || !prompt.value.trim() || draftText().length>PROMPT_LIMIT)
    return; if (mode === 'live' && history.chats.some(c => isArchived(c, session) && c.turns.some(t => !finished(t.snapshot))) && !confirm('A saved task from a previous server session is unresolved. Check fal history to avoid duplicate spending before continuing. Have you checked?')) return; if (mode === 'live' && !confirm('This sends your prompt and attached image to fal. Generation may cost money. Continue?'))
    return; busy = true; error = ''; const r: RequestInput = { key: crypto.randomUUID(), prompt: draftText(), consent: true, conversation: active()?.snapshot?.fal.conversation_id, artifact, image }; const t: Turn = { key: r.key, prompt: r.prompt, state: 'submitting', startedAt: Date.now(), attachment: attachmentName || undefined }; const chat = current(); if (!chat) { busy = false; return; } chat.session = session; if (!turns.length) chat.title = titleFor(r.prompt); chat.updated = Date.now(); turns.push(t); persist(); const oldReference=referenceUrl; clearDraft(); render(); try {
    update(t, await api<JobView>('/api/jobs', r));
}
catch (e) {
    if (e instanceof ApiError && [400, 403, 409, 429].includes(e.status)) {
        turns.pop();
        if (!turns.length) chat.title = 'New conversation';
        prompt.value = r.prompt;
        image = r.image;
        artifact = r.artifact; referenceUrl=oldReference;
        attachmentName = t.attachment ?? '';
        setAttachment();
    }
    else {
        t.state = 'unknown';
    }
    persist();
    error = e instanceof Error ? e.message : 'Request not confirmed.';
}
finally {
    busy = false;
    render();
    schedule();
    thread.lastElementChild?.scrollIntoView({ block: 'nearest' });
} });
function attachFile(f: File) {
    if (!ready || busy || archived() || locked()) return;
    const version = ++attachmentVersion; readingAttachment = false;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 4 * 1024 * 1024 || !f.size) {
        error = 'Choose a PNG, JPEG or WebP up to 4 MB.'; file.value = ''; render(); return;
    }
    const reader = new FileReader(); readingAttachment = true; send.disabled = true;
    reader.onload = () => { if (version !== attachmentVersion) return; readingAttachment = false; if (busy || locked()) { render(); return; } image = String(reader.result); artifact = undefined; referenceUrl=undefined; attachmentName = f.name; error = ''; setAttachment(); render(); };
    reader.onerror = () => { if (version === attachmentVersion) { readingAttachment = false; error = 'Could not read file.'; render(); } };
    reader.readAsDataURL(f);
}
file.addEventListener('change', () => { const f = file.files?.[0]; if (f) attachFile(f); });
const composer = $('composer');
composer.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); composer.classList.add('dragging'); } });
composer.addEventListener('dragleave', () => composer.classList.remove('dragging'));
composer.addEventListener('drop', e => { e.preventDefault(); composer.classList.remove('dragging'); const f = e.dataTransfer?.files[0]; if (f) attachFile(f); });
prompt.addEventListener('input',composerState); ratio.addEventListener('change',composerState); style.addEventListener('change',composerState); $('search-chats').addEventListener('input',renderHistory);
prompt.addEventListener('paste',e=>{const f=Array.from(e.clipboardData?.files??[]).find(f=>f.type.startsWith('image/')); if(f){e.preventDefault();attachFile(f);}});
prompt.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !send.disabled) { e.preventDefault(); (composer as HTMLFormElement).requestSubmit(); } });
newButton.onclick = createChat;
$('sidebar-new').onclick = createChat;
function setSidebar(open: boolean) { document.body.classList.toggle('sidebar-open', open); $('sidebar-toggle').setAttribute('aria-expanded', String(open)); }
setSidebar(!window.matchMedia('(max-width: 900px)').matches);
$('sidebar-toggle').onclick = () => setSidebar(!document.body.classList.contains('sidebar-open'));
$('sidebar-close').onclick = () => setSidebar(false);
$('sidebar-backdrop').onclick = () => setSidebar(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&window.matchMedia('(max-width: 900px)').matches&&!$<HTMLDialogElement>('image-dialog').open)setSidebar(false);});
function setTheme(dark: boolean) { document.documentElement.classList.toggle('dark', dark); $('theme').textContent = dark ? '☀' : '☾'; $('theme').setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme'); try { localStorage.setItem('form-theme', dark ? 'dark' : 'light'); } catch { /* preference only */ } }
try { setTheme(localStorage.getItem('form-theme') === 'dark'); } catch { setTheme(false); }
$('theme').onclick = () => setTheme(!document.documentElement.classList.contains('dark'));
$('close-image').onclick = () => $<HTMLDialogElement>('image-dialog').close();
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-prompt]'))
    b.onclick = () => reusePrompt(b.dataset.prompt ?? '');
for(const b of document.querySelectorAll<HTMLButtonElement>('[data-test-prompt]'))b.onclick=()=>{if(!busy&&!locked()&&!archived()){ $('workspace-info').removeAttribute('open'); reusePrompt(b.dataset.testPrompt??''); }};
document.addEventListener('click', e=>{const panel=$('workspace-info');if(panel.hasAttribute('open')&&e.target instanceof Node&&!panel.contains(e.target))panel.removeAttribute('open');});
try {
    send.disabled = true;
    if(await initializeAuthentication()){
    const config = await api<{
        mode: string;
        remaining: number;
        sessionId: string;
        localModel?:string;
    }>('/api/config');
    mode = config.mode; localModel=config.localModel??localModel; remaining=config.remaining; session = config.sessionId; $('fixture-tools').hidden=mode!=='fixture'; $('mode').classList.toggle('fixture',mode==='fixture'); $('mode').classList.toggle('ready',mode==='live'||mode==='local');
    restore(); ready = true; persist();
    $('mode').textContent = mode === 'live' ? 'Live · metered' : mode === 'fixture' ? 'TEST FIXTURE' : mode==='local'?(localModel.startsWith('Realistic')?'Local · Realistic Vision':'Local · SD 1.5'):'Preview · no spend';
    $('note').textContent = mode === 'preview' ? 'Generation is disabled in preview mode.' : mode === 'fixture' ? 'Scripted UI scenarios use static sample media. No AI calls or credits.' : mode==='local'?'Real image generation runs on the local CPU, without fal credits. Add an Avoid: line for negative prompts.':'Generation requires approval and may use fal credits. Image uploads go to fal. Style and aspect are preferences.';
    document.body.classList.remove('auth-required'); $('auth-gate').hidden=true;
    }
}
catch (e) {
    if(document.body.classList.contains('auth-required'))authGate(e instanceof ApiError && (e.status===401||e.status===403) ? e.message : 'Google sign-in could not connect. Please try again.');
    else error = 'Could not connect to the server.';
}
render();
if (locked())
    void poll();
