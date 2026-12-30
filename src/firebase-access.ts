import type { IncomingMessage } from 'node:http';

export type PublicFirebaseConfig = {
    apiKey: string;
    authDomain: string;
    projectId: string;
    appId: string;
};
export type FirebaseSettings = {
    publicConfig: PublicFirebaseConfig;
    allowedEmails: ReadonlySet<string>;
};
export type StudioIdentity = { uid: string; email: string };
export class FirebaseAccessError extends Error {
    constructor(message: string, readonly status: 401 | 403) { super(message); }
}

export function firebaseSettings(env: NodeJS.ProcessEnv, mode: string): FirebaseSettings | null {
    if (env.FIREBASE_AUTH_ENABLED !== 'true') return null;
    // Firebase-enabled providers currently support live only; local/fixture
    // retain the original, protected Basic gate and local-media flow.
    if (!['preview', 'live'].includes(mode)) throw new Error('Firebase sign-in is supported in preview or live mode; disable it for local/fixture mode.');
    const apiKey = env.FIREBASE_API_KEY?.trim() ?? '';
    const authDomain = env.FIREBASE_AUTH_DOMAIN?.trim() ?? '';
    const projectId = env.FIREBASE_PROJECT_ID?.trim() ?? '';
    const appId = env.FIREBASE_APP_ID?.trim() ?? '';
    if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) || authDomain !== projectId + '.firebaseapp.com' ||
        !/^[A-Za-z0-9_-]{20,200}$/.test(apiKey) || !/^1:\d+:web:[a-f0-9]+$/i.test(appId)) {
        throw new Error('Set the complete Firebase web configuration for the dedicated Form Studio project (default firebaseapp.com auth domain).');
    }
    const entries = (env.FIREBASE_ALLOWED_EMAILS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (entries.length > 50 || entries.some(s => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(s))) throw new Error('FIREBASE_ALLOWED_EMAILS must be a comma-separated list of exact email addresses, at most 50.');
    if (mode === 'live' && entries.length === 0) throw new Error('Firebase live mode requires a nonempty verified email allowlist before exposing a metered provider.');
    return { publicConfig: { apiKey, authDomain, projectId, appId }, allowedEmails: new Set(entries) };
}

type FirebaseClaim = {
    aud?: unknown; iss?: unknown; sub?: unknown; uid?: unknown;
    exp?: unknown; iat?: unknown; auth_time?: unknown; email?: unknown; email_verified?: unknown;
    firebase?: {sign_in_provider?: unknown};
};

// Called only after signature and Firebase certificate validation by Admin SDK.
// This extra application policy rejects the wrong project, stale tokens,
// non-Google identities, unverified emails, and unauthorized accounts.
export function authorizeVerifiedClaims(claims: FirebaseClaim, settings: FirebaseSettings, now = Math.floor(Date.now() / 1000)): StudioIdentity {
    const project = settings.publicConfig.projectId;
    if (claims.aud !== project || claims.iss !== 'https://securetoken.google.com/' + project ||
        typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128 ||
        claims.uid !== claims.sub || typeof claims.exp !== 'number' || claims.exp <= now ||
        typeof claims.iat !== 'number' || claims.iat > now + 30 ||
        typeof claims.auth_time !== 'number' || claims.auth_time > now + 30) {
        throw new FirebaseAccessError('Session expired or invalid. Sign in again.', 401);
    }
    if (claims.firebase?.sign_in_provider !== 'google.com' || claims.email_verified !== true ||
        typeof claims.email !== 'string' || !claims.email.trim()) {
        throw new FirebaseAccessError('Use a verified Google account to sign in.', 403);
    }
    const email = claims.email.trim().toLowerCase();
    if (settings.allowedEmails.size && !settings.allowedEmails.has(email)) {
        throw new FirebaseAccessError('This Google account does not have access to Form Studio.', 403);
    }
    return { uid: claims.sub, email };
}

type Verify = (token: string) => Promise<FirebaseClaim>;
export async function createFirebaseAuthenticator(settings: FirebaseSettings, verify?: Verify) {
    // Firebase Admin uses the configured project ID and Google's public certs
    // to verify ID tokens. No private service-account key is needed here.
    if (!verify) {
        const { initializeApp } = await import('firebase-admin/app');
        const { getAuth } = await import('firebase-admin/auth');
        const admin = initializeApp({ projectId: settings.publicConfig.projectId });
        verify = token => getAuth(admin).verifyIdToken(token);
    }
    const checkedVerify = verify;
    return async (req: IncomingMessage): Promise<StudioIdentity> => {
        const value = req.headers.authorization;
        if (typeof value !== 'string' || value.length > 8192 || !/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) throw new FirebaseAccessError('Sign in with Google to continue.', 401);
        let claims: FirebaseClaim;
        try { claims = await checkedVerify(value.slice(7)); }
        catch { throw new FirebaseAccessError('Session expired or invalid. Sign in again.', 401); }
        return authorizeVerifiedClaims(claims, settings);
    };
}
