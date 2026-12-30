import test from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage } from 'node:http';
import { firebaseSettings, authorizeVerifiedClaims, createFirebaseAuthenticator, FirebaseAccessError } from '../src/firebase-access.js';

const projectId='form-studio-test';
const env={
    FIREBASE_AUTH_ENABLED:'true',
    FIREBASE_PROJECT_ID:projectId,
    FIREBASE_AUTH_DOMAIN:projectId+'.firebaseapp.com',
    FIREBASE_API_KEY:'public-test-web-config-key-not-real',
    FIREBASE_APP_ID:'1:123456789:web:abcdef1234567890',
    FIREBASE_ALLOWED_EMAILS:'owner@example.com, reviewer@example.org'
};
const settings=firebaseSettings(env,'live')!;
const now=1_800_000_000;
const claim={aud:projectId,iss:'https://securetoken.google.com/'+projectId,sub:'owner-uid',uid:'owner-uid',exp:now+3600,iat:now-60,auth_time:now-120,email:'Owner@example.com',email_verified:true,firebase:{sign_in_provider:'google.com'}};
test('Firebase is optional and fails closed on bad config or live without allowlist',()=>{
    assert.equal(firebaseSettings({FIREBASE_AUTH_ENABLED:'false'},'preview'),null);
    assert.throws(()=>firebaseSettings({FIREBASE_AUTH_ENABLED:'true'},'preview'),/complete Firebase web configuration/);
    assert.throws(()=>firebaseSettings({...env,FIREBASE_AUTH_DOMAIN:'evil.example'},'preview'),/complete Firebase web configuration/);
    assert.throws(()=>firebaseSettings({...env,FIREBASE_ALLOWED_EMAILS:''},'live'),/allowlist/);
    assert.throws(()=>firebaseSettings({...env,FIREBASE_ALLOWED_EMAILS:'*'},'live'),/email addresses/);
    assert.throws(()=>firebaseSettings(env,'local'),/preview or live/);
    assert.throws(()=>firebaseSettings(env,'fixture'),/preview or live/);
    assert.equal(firebaseSettings({...env,FIREBASE_ALLOWED_EMAILS:''},'preview')?.allowedEmails.size,0);
});
test('verified Google claims return a scoped UID and normalized allowlisted email',()=>{
    assert.deepEqual(authorizeVerifiedClaims(claim,settings,now),{uid:'owner-uid',email:'owner@example.com'});
});
test('wrong Firebase audience/issuer, expired, future issued, future auth, missing UID are rejected',()=>{
    for(const invalid of [{aud:'different-project'},{iss:'https://securetoken.google.com/else'},{exp:now},{iat:now+999},{auth_time:now+999},{sub:''},{uid:'another'}]){
        assert.throws(()=>authorizeVerifiedClaims({...claim,...invalid},settings,now),(err:unknown)=>err instanceof FirebaseAccessError && err.status===401);
    }
});
test('unverified email, non-Google sign in, and accounts outside allowlist cannot use live',()=>{
    for(const invalid of [{email:'unknown@example.com'},{email_verified:false},{firebase:{sign_in_provider:'password'}},{email:''}]){
        assert.throws(()=>authorizeVerifiedClaims({...claim,...invalid},settings,now),(err:unknown)=>err instanceof FirebaseAccessError && err.status===403);
    }
});
test('Bearer verification always runs, Basic cannot bypass Firebase, verifier failure denies access',async()=>{
    const current=Math.floor(Date.now()/1000);
    let verified=0;
    const authenticate=await createFirebaseAuthenticator(settings,async token=>{
        verified++;
        if(token!=='header.payload.signature')throw new Error('Invalid signature');
        return {...claim,iat:current-10,auth_time:current-10,exp:current+3600};
    });
    function req(authorization?:string){return {headers:{authorization}} as IncomingMessage;}
    await assert.rejects(()=>authenticate(req()),{status:401});
    await assert.rejects(()=>authenticate(req('Basic abc123')),{status:401});
    assert.equal(verified,0);
    await assert.rejects(()=>authenticate(req('Bearer forged.fake.token')),{status:401});
    assert.equal(verified,1);
    assert.equal((await authenticate(req('Bearer header.payload.signature'))).uid,'owner-uid');
    assert.equal(verified,2);
});
