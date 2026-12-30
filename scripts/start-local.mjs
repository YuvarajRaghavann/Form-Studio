import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const profile=process.env.LOCAL_SD_PROFILE??(process.argv.includes('--sd15')?'sd15':'realistic');
if(!['sd15','realistic'].includes(profile)){console.error('LOCAL_SD_PROFILE must be sd15 or realistic.');process.exit(1);}
const cli=resolve(process.env.LOCAL_SD_CLI||('.local-model/bin/sd-cli'+(process.platform==='win32'?'.exe':'')));
const model=resolve(process.env.LOCAL_SD_MODEL||(profile==='realistic'?'.local-model/realistic-vision-v6.safetensors':'.local-model/sd15.safetensors'));
const vae=profile==='realistic'?resolve(process.env.LOCAL_SD_VAE||'.local-model/vae-ft-mse.safetensors'):undefined;
if(!existsSync(cli)||!existsSync(model)||(vae&&!existsSync(vae))){
    console.error('Local model/runtime unavailable. Run npm run local:setup, or set LOCAL_SD_CLI / LOCAL_SD_MODEL.');
    process.exit(1);
}
// Force loopback and disable paid/fake providers even if the original .env enabled them.
const env={...process.env,LOCAL_ENABLED:'true',LIVE_ENABLED:'false',TEST_FIXTURE:'false',FAL_KEY:'',LOCAL_SD_CLI:cli,LOCAL_SD_MODEL:model,LOCAL_SD_PROFILE:profile,LOCAL_SD_VAE:vae??'',LOCAL_SD_THREADS:process.env.LOCAL_SD_THREADS??'4',LOCAL_SD_STEPS:process.env.LOCAL_SD_STEPS??(profile==='realistic'?'24':'16'),HOST:'127.0.0.1',STUDIO_PASSWORD:''};
const p=spawn(process.execPath,['--env-file-if-exists=.env','dist/src/server.js'],{env,stdio:'inherit',windowsHide:true,shell:false});
p.once('error',e=>{console.error(e.message);process.exitCode=1;});
p.once('exit',(code,signal)=>{process.exitCode=code??(signal?1:0);});
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>p.kill(sig));
