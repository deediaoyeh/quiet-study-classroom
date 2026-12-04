import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const sandbox={window:{}};vm.runInNewContext(readFileSync(new URL('../config.js',import.meta.url),'utf8'),sandbox,{timeout:1000});
const c=sandbox.window.QS_CONFIG;
if(!c?.supabaseUrl||!c?.publishableKey)throw Error('請先填寫 config.js 的 Supabase URL 與 Publishable key。');
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.supabaseUrl))throw Error('請填入標準 Supabase 專案 URL，末尾不要加斜線。');
if(c.publishableKey.startsWith('sb_secret_'))throw Error('管理金鑰不能放在前端。請立即撤銷／輪替已曝光的金鑰！');
if(!c.publishableKey.startsWith('sb_publishable_')){try{const payload=JSON.parse(Buffer.from(c.publishableKey.split('.')[1],'base64url').toString());if(payload.role!=='anon')throw Error();}catch{throw Error('只允許 Publishable key 或 anon key。');}}
console.log('公開設定檢查通過（不代表雲端已連線）。');
