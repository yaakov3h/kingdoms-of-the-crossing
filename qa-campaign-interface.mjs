import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const base=process.env.BASE||'http://127.0.0.1:5209', before=process.env.BEFORE;
const out=process.env.SHOTS; if(out) await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME||undefined,args:['--no-sandbox']});
const key='kingdom-independent.saves.v1', factions=['mars','crystal','grove','tide'];
const box=async(p,s)=>await p.locator(s).first().boundingBox();
const shot=async(p,name)=>{if(out)await p.screenshot({path:`${out}/${name}.png`,animations:'allow'});};
const state=(p)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const change=(p,fn)=>p.evaluate(({k,script})=>{const saves=JSON.parse(localStorage.getItem(k));Function('g',script)(saves[0].game);localStorage.setItem(k,JSON.stringify(saves));},{k:key,script:fn});
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const canvas='.canvas canvas:not(.minimap)';
async function rendered(p){await p.waitForFunction(sel=>{const source=document.querySelector(sel);if(!source||source.width<40||source.height<40)return false;const sample=document.createElement('canvas');sample.width=12;sample.height=12;const x=sample.getContext('2d');x.drawImage(source,0,0,12,12);const d=x.getImageData(0,0,12,12).data, colors=new Set();for(let i=0;i<d.length;i+=4)colors.add(`${d[i]},${d[i+1]},${d[i+2]}`);return colors.size>20;},canvas);}

const nav=(p,name,mobile)=>action(p.getByRole('navigation',{name:'מסכי המשחק'}).getByRole('button',{name,exact:true}),mobile);
const action=(l,m)=>m?l.tap():l.click();
async function restore(p,m){await p.reload();await action(btn(p,'פתיחה').first(),m);await p.locator(canvas).waitFor();await p.waitForTimeout(300);}
async function session(url,w,h,m,f,save){const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:m,hasTouch:m,acceptDownloads:true});const p=await ctx.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});await p.goto(url);if(save){await p.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[key,save]);await restore(p,m);}else{await action(btn(p,'מערכה חדשה'),m);await action(p.locator(`[data-faction=${f}]`).last(),m);await action(btn(p,'יצירת מערכה נפרדת'),m);await p.locator(canvas).waitFor();await p.waitForTimeout(350);}return{ctx,p,errors};}
async function noX(p){assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'document width');const navBox=await box(p,'footer nav');assert.ok(navBox.x>=0&&navBox.y+navBox.height<=await p.evaluate(()=>innerHeight));}
try{
 for(const [w,h,m] of [[320,700,true],[390,844,true],[1366,860,false]])for(const f of factions){
  const {ctx,p,errors}=await session(base,w,h,m,f);const save=await state(p);assert.equal(save[0].game.faction,f);await noX(p);assert.ok((await box(p,canvas)).height>h*.65,'map coverage');
  const isVisual=(f==='mars'&&(w===390||w===1366));
  let old;
  if(isVisual){await rendered(p);await shot(p,`map-after-${w}`);if(before){old=await session(before,w,h,m,f,save);await rendered(old.p);await shot(old.p,`map-before-${w}`);}}
  await nav(p,'עיר',m);await noX(p);assert.equal(await p.locator('.town-command .cityhit').count(),6);
  const townScene=p.locator('.town-command .panorama>img');await townScene.evaluate(img=>img.decode());
  if(isVisual){await shot(p,`town-after-${w}`);if(old){await nav(old.p,'עיר',m);await old.p.locator('.panorama>img').evaluate(img=>img.decode());await shot(old.p,`town-before-${w}`);await old.ctx.close();}}
  await action(p.locator('.hit-silo'),m);await p.getByRole('dialog').waitFor();assert.match(await p.locator('dialog').innerText(),/מחסן המשאבים/);await action(btn(p,'סגירה'),m);
  if(m){await action(btn(p,'למדור הגיוס'),m);assert.equal(await p.evaluate(()=>document.activeElement?.textContent),'גיוס');}
  const previous=(await state(p))[0].game,unit=p.locator('[data-recruit-kind="0"]').first();await action(unit,m);await p.getByRole('dialog').waitFor();
  if(isVisual)await shot(p,`recruit-sheet-after-${w}`);
  await action(btn(p,'גיוס ×1'),m);
  assert.equal(await p.locator('[data-active-city-army] .recruit-feedback').count(),1);assert.equal(await p.locator('[data-recruit-kind="0"] .recruit-feedback').count(),1);
  const recruited=(await state(p))[0].game;assert.equal(recruited.army.length,previous.army.length+1);assert.equal(recruited.recruitmentStock[0],previous.recruitmentStock[0]-1);assert.ok(recruited.gold<previous.gold);
  if(isVisual)await shot(p,`recruit-feedback-after-${w}`);
  await restore(p,m);const loaded=(await state(p))[0].game;assert.deepEqual(loaded,recruited);
  if(isVisual){
   await change(p,`const s=g.sites.find(x=>x.type==='ruin'&&x.guard);g.pos=s.id;g.heroes[0].pos=s.id;g.gold=200;`);await restore(p,m);await action(btn(p,'קרב באתר'),m);await p.locator('.battle-unit').first().waitFor();await rendered(p);assert.ok((await box(p,canvas)).height>180);if(out)await shot(p,`battle-after-${w}`);
   await action(btn(p,'קרב אוטומטי'),m);await action(btn(p,'אישור'),m);await p.locator('.map-mode').waitFor();assert.equal((await state(p))[0].game.battle,null);
   const [download]=await Promise.all([p.waitForEvent('download'),(async()=>{await action(btn(p,'תפריט'),m);await action(btn(p,'יצוא גיבוי'),m);})()]);const path=await download.path();const backup=await fs.readFile(path);const [chooser]=await Promise.all([p.waitForEvent('filechooser'),action(btn(p,'יבוא שמירה'),m)]);await chooser.setFiles({name:'campaign.json',mimeType:'application/json',buffer:backup});await p.locator(canvas).waitFor();assert.equal((await state(p)).length,2);
  }
  assert.deepEqual(errors,[]);await ctx.close();console.log('PASS',w,f,'town, recruitment, refresh',isVisual?'backup import/export, guarded-site battle, auto-resolve':'');
 }
}finally{await browser.close();}
