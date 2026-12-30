import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';

// The browser SDK configuration is public, never a provider/service account key.
type WebConfig = { apiKey:string; authDomain:string; projectId:string; appId:string };
export type FirebaseBridge = {
    uid: string | null;
    name: string | null;
    token(): Promise<string>;
    signIn(): Promise<void>;
    signOut(): Promise<void>;
    watchIdentity(): void;
};
export async function firebaseBridge(config: WebConfig): Promise<FirebaseBridge> {
    const auth = getAuth(initializeApp(config));
    const current = await new Promise<User|null>((resolve,reject)=>{
        const unsubscribe = onAuthStateChanged(auth,user=>{unsubscribe();resolve(user);},err=>{unsubscribe();reject(err);});
    });
    return {
        uid:current?.uid ?? null,
        name:current?.displayName ?? current?.email ?? null,
        token:async()=>{
            const user=auth.currentUser;
            if(!user || user.uid!==current?.uid)throw new Error('Google sign-in is required.');
            return user.getIdToken();
        },
        signIn:async()=>{
            const provider=new GoogleAuthProvider();
            provider.setCustomParameters({ prompt:'select_account' });
            await signInWithPopup(auth,provider);
            location.reload();
        },
        signOut:async()=>{ await signOut(auth); location.reload(); },
        watchIdentity:()=>{onAuthStateChanged(auth,user=>{if((user?.uid??null)!==(current?.uid??null))location.reload();});}
    };
}
