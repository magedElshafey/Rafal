// Documentation/artifact checks only. No network, credentials or application mutation.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {dirname,resolve,relative,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const home=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const feature=resolve(home,'..');
const read=p=>readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const hash=s=>createHash('sha256').update(s).digest('hex').toUpperCase();
const canonical=name=>read(resolve(feature,existsSync(resolve(feature,`canonical/${name}.txt`))?`canonical/${name}.txt`:`${name}.md`));
assert.equal(hash(canonical('requirements')),'92F39314E44314EFCEDA8565D78B0D0D4A254C566205A422B1EB39217E8BB664');
const api=canonical('api-contract');
assert.equal(hash(api),'8C3C1F1369F398EE9D69C4E59ED04B27CF1F2F6C0EE257F6B8221E0DEA05291E');
const collection=JSON.parse(read(resolve(home,'postman/partial-returns.postman_collection.json')));
const env=JSON.parse(read(resolve(home,'postman/partial-returns.postman_environment.json')));
assert.equal(collection.info.schema,'https://schema.getpostman.com/json/collection/v2.1.0/collection.json');
for(const v of env.values)if(/token|key|verification|base_url/.test(v.key))assert.equal(v.value,'',v.key+' must be empty');
const declared=new Set(env.values.map(v=>v.key).concat(collection.variable.map(v=>v.key),'command_key'));
const methods=new Set([...api.matchAll(/^### [CESGP]\d+\. (GET|POST|DELETE) (.+)$/gm)].map(m=>m[1]+' '+m[2]));
for(const p of ['/orders','/orders/{orderNumber}','/dashboard/orders','/dashboard/orders/{id}','/dashboard/orders/statuses'])methods.add('GET '+p);
for(const m of ['GET','POST'])methods.add(m+' /orders/{orderNumber}/return-request');
for(const p of ['/dashboard/return-requests/{id}/approve','/dashboard/return-requests/{id}/reject','/orders/lookup','/orders/{orderNumber}/cancel'])methods.add('POST '+p);
methods.add('PATCH /dashboard/orders/{id}/status');
const all=[];const walk=items=>{for(const i of items)i.item?walk(i.item):all.push(i);};walk(collection.item);
for(const item of all){
 const r=item.request;
 assert.ok(r.method&&r.url&&Array.isArray(r.header),item.name);
 let path=r.url.replace('{{base_url}}','').split('?')[0];
 path=path.replaceAll('{{order_number}}','{orderNumber}').replaceAll('{{order_id}}','{id}').replaceAll('{{evidence_id}}','{evidenceId}').replaceAll('{{attempt_id}}','{attemptId}').replaceAll('{{return_id}}',path.startsWith('/dashboard/')?'{id}':'{returnId}');
 assert.ok(methods.has(r.method+' '+path),item.name+' undocumented method/path '+path);
 for(const m of JSON.stringify(r).matchAll(/\{\{([^}]+)\}\}/g))assert.ok(declared.has(m[1]),'undeclared '+m[1]);
 if(r.body?.mode==='raw')JSON.parse(r.body.raw.replace(/\{\{(?:order_version|return_version|order_line_id|return_id|order_id|attempt_id)\}\}/g,'1').replace(/\{\{[^}]+\}\}/g,'placeholder'));
 for(const response of item.response??[])JSON.parse(response.body);
 for(const event of item.event??[])new Function('pm',event.script.exec.join('\n'));
 if(item.name.startsWith('S10'))assert.equal(item.response.length,0,'No saved raw bank response');
}
assert.equal(all.length,50);
assert.equal(collection.item[0].item.length,13);
const inventory=read(resolve(home,'endpoint-inventory.md'));
for(const id of [...methods].filter(x=>/return-context|return-access-grants/.test(x)))assert.ok(inventory.includes(id.split(' ')[1]));
for(const id of ['C1','C2','C3','C4','C5','C6','E1','E2','E3','E4','G1','S1','S2','S3','S4','S5','S6','S7','S8','S9','S10','P1','O1','L1','U1'])assert.ok(inventory.includes('## '+id+' —'),id);
const decisions=read(resolve(home,'decision-register.md'));
for(let i=1;i<=17;i++)assert.ok(decisions.includes('| P-'+String(i).padStart(2,'0')+' |'));
assert.ok(decisions.includes('| UX-01 |'));
const acceptance=read(resolve(home,'acceptance-checklist.md'));
assert.equal([...acceptance.matchAll(/\| US-\d+ AC-\d+ \|/g)].length,43);
assert.equal([...acceptance.matchAll(/\| US-\d+ AS-\d+ \|/g)].length,15);
const slug=s=>s.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s/g,'-');
const files=[];function visit(dir){for(const d of readdirSync(dir,{withFileTypes:true})){const p=resolve(dir,d.name);d.isDirectory()?visit(p):files.push(p);}}visit(home);
if(existsSync(resolve(feature,'canonical')))for(const name of ['START-HERE.md','requirements.md','api-contract.md','architecture-decisions.md','audit-report.md','implementation-plan.md','phase-08-qa.md','references/README.md','references/api-reference.md'])files.push(resolve(feature,name));
let links=0;
for(const file of files.filter(p=>extname(p)==='.md')){
 const text=read(file);
 for(const m of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)){
  const url=m[1];if(/^(https?:|mailto:)/.test(url))continue;
  const [p,anchor]=url.split('#');const target=p?resolve(dirname(file),decodeURIComponent(p)):file;
  assert.ok(existsSync(target),'Broken link '+relative(home,file)+' -> '+url);
  if(anchor&&extname(target)==='.md'){
   const headings=[...read(target).matchAll(/^#{1,6} (.+)$/gm)].map(h=>slug(h[1]));
   assert.ok(headings.includes(anchor),'Broken anchor '+url);
  }
  links++;
 }
}
const bank=JSON.parse(api.match(/### S10\.[\s\S]*?```json\n([\s\S]*?)\n```/)[1]).data.iban;
const rearranged=(bank.slice(4)+bank.slice(0,4)).replace(/[A-Z]/g,c=>String(c.charCodeAt(0)-55));
const remainder=BigInt(rearranged)%97n;
assert.notEqual(remainder,1n,'Recheck H-02 if canonical changes');
for(const file of files.filter(p=>['.md','.json'].includes(extname(p)))){
 const text=read(file);
 assert.ok(!/[A-Z]:[\\/](?:personal-projects|Users)/i.test(text),'Workstation path in package '+file);
 assert.ok(!/Bearer\s+(?!\{\{)[A-Za-z0-9_-]{20,}/.test(text),'Literal credential candidate '+file);
 assert.ok(!/rafal-local-(?:staff|customer)-\d+|rafal-local-only/.test(text),'Fixture credential '+file);
}
const manifestPath=resolve(feature,'manifest.json');
let manifestFiles=null;
if(existsSync(manifestPath)){
 const manifest=JSON.parse(read(manifestPath));
 for(const entry of manifest.files){
  const p=resolve(feature,entry.path);
  assert.ok(!relative(feature,p).startsWith('..'),'Manifest path escapes package');
  const bytes=readFileSync(p);
  assert.equal(bytes.length,entry.bytes,entry.path+' byte count');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256,entry.path+' SHA-256');
 }
 manifestFiles=manifest.files.length;
}
console.log(JSON.stringify({canonicalHashes:'matched',requests:all.length,operationIds:25,criteria:43,alternatives:15,decisions:18,relativeLinks:links,manifestFiles,postmanScripts:'syntax valid',credentialPlaceholders:'empty',H02:{length:bank.length,mod97:String(remainder),valid:false}},null,2));
