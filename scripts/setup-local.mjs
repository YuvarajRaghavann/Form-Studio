import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, renameSync, rmSync, chmodSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { platform, arch } from 'node:process';

const root = resolve('.local-model');
const binaryDir = join(root, 'bin');
const profile = process.env.LOCAL_SD_PROFILE ?? (process.argv.includes('--sd15')?'sd15':'realistic');
if(!['sd15','realistic'].includes(profile)) { console.error('LOCAL_SD_PROFILE must be sd15 or realistic.'); process.exit(1); }
const model = join(root, profile==='realistic'?'realistic-vision-v6.safetensors':'sd15.safetensors');
const vae = join(root,'vae-ft-mse.safetensors');
const release = 'master-1352-400a530';
const windows = platform === 'win32';
if(arch !== 'x64' || (!windows && platform !== 'linux')) {
    console.error('Automated setup supports x64 Windows and Linux. Use a matching official stable-diffusion.cpp CPU build for your platform and set LOCAL_SD_CLI / LOCAL_SD_MODEL.');
    process.exit(1);
}
const asset = windows ? 'sd-master-400a530-bin-win-cpu-x64.zip' : 'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64.zip';
const assetHash = windows ? '3e33a8c40f7527dcf2a9e0942f44df200529badc1ba7e747c3bc023dcd7e4be0' : 'd4ea6a1a1e3d98ae55efb136ea62c1e86406547896766fc14dd75cc75e9393dd';
const modelURL = profile==='realistic'?'https://huggingface.co/SG161222/Realistic_Vision_V6.0_B1_noVAE/resolve/9a857a696b9aabbf509073e0aa55ec8200b6ef7d/Realistic_Vision_V6.0_NV_B1_fp16.safetensors':'https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/resolve/451f4fe16113bff5a5d2269ed5ad43b0592e9a14/v1-5-pruned-emaonly.safetensors';
const modelHash = profile==='realistic'?'c48bfd159cd7a6507b128685e963c398fa72399cefafaf603781df50ce836cc7':'6ce0161689b3853acaa03779ec93eafe75a02f4ced659bee03f50797806fa2fa';
const vaeURL='https://huggingface.co/stabilityai/sd-vae-ft-mse-original/resolve/629b3ad3030ce36e15e70c5db7d91df0d60c627f/vae-ft-mse-840000-ema-pruned.safetensors';
const vaeHash='735e4c3a447a3255760d7f86845f09f937809baa529c17370d83e4c3758f3c75';
mkdirSync(root,{recursive:true}); mkdirSync(binaryDir,{recursive:true});
const binary=join(binaryDir,windows?'sd-cli.exe':'sd-cli');
const zip=join(root,asset);
function run(exe,args){
    const result=spawnSync(exe,args,{stdio:'inherit',windowsHide:true,shell:false});
    if(result.error||result.status!==0) throw new Error(exe+' failed: '+(result.error?.message??result.status));
}
async function checksum(file){
    const hash=createHash('sha256');
    for await(const chunk of createReadStream(file)) hash.update(chunk);
    return hash.digest('hex');
}
async function download(url,path,want){
    if(existsSync(path)){
        if(await checksum(path)===want){console.log('Verified cached '+path);return;}
        throw new Error('Existing file failed SHA-256 verification. Remove it manually and retry: '+path);
    }
    const temp=path+'.part';
    try {
        run(windows?'curl.exe':'curl',['--fail','--location','--retry','2','--connect-timeout','20','--output',temp,url]);
        if(await checksum(temp)!==want) throw new Error('Downloaded file did not match expected SHA-256: '+path);
        renameSync(temp,path);
    } catch(e) { rmSync(temp,{force:true}); throw e; }
}
try {
    console.log('Local mode downloads '+(profile==='realistic'?'~2.5 GB':'~4.3 GB')+' of public model weights and a CPU runtime. No API key, account, or paid credits.');
    console.log('Model license: CreativeML OpenRAIL-M. '+(profile==='realistic'?'https://huggingface.co/SG161222/Realistic_Vision_V6.0_B1_noVAE':'https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5'));
    await download('https://github.com/leejet/stable-diffusion.cpp/releases/download/'+release+'/'+asset,zip,assetHash);
    if(!existsSync(binary)){
        if(windows) run('tar.exe',['-xf',zip,'-C',binaryDir]); else run('unzip',['-oq',zip,'-d',binaryDir]);
    }
    if(!existsSync(binary))throw new Error('Executable missing after extraction. See stable-diffusion.cpp release docs.');
    if(!windows)chmodSync(binary,0o755);
    await download(modelURL,model,modelHash);
    if(profile==='realistic') await download(vaeURL,vae,vaeHash);
    console.log('Verified model and runtime archive. Run npm run local'+(profile==='sd15'?' -- --sd15':''));
} catch(e){
    console.error(e instanceof Error?e.message:e); process.exitCode=1;
}
