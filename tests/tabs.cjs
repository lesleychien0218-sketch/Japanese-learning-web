const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
const key='japanese-practice-units-v2';
const url='http://127.0.0.1:8976/prototype/index.html';
const settle=p=>p.waitForFunction(()=>!busy);
const tap=async(p,id)=>{await p.locator('#'+id).tap();await settle(p)};
const start=async(p,id)=>{await p.locator('#heading-'+id).locator('..').getByRole('button',{name:/開始練習|繼續練習/}).click();await settle(p)};
const storage=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const tile=async(p,i)=>{await p.locator('#bank [data-tile="'+i+'"]').tap();await settle(p)};
async function solve(p){for(let i=0,n=await p.locator('#bank button').count();i<n;i++)await tile(p,i);await tap(p,'check')}
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const fallback of [false,true]){
   const c=await browser.newContext({...devices['Pixel 7']});
   if(fallback)await c.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
   const a=await c.newPage(),b=await c.newPage();
   const errors=[];for(const p of [a,b])p.on('pageerror',e=>errors.push(String(e)));
   await Promise.all([a.goto(url),b.goto(url)]);
   assert.equal(await a.evaluate(k=>localStorage.getItem(k),key),null,'load is read only');
   await Promise.all([start(a,'daily'),start(b,'restaurant')]);
   await Promise.all([tile(a,0),tile(b,1)]);
   await Promise.all([tap(a,'hint'),tap(b,'hint')]);
   let s=await storage(a);
   assert.deepEqual(s.units.daily.records[0].selected,[0]);assert.deepEqual(s.units.restaurant.records[0].selected,[1]);
   assert.equal(s.units.daily.records[0].hintLevel,1);assert.equal(s.units.restaurant.records[0].hintLevel,1);
   await tap(a,'reset');
   for(let i=0;i<6;i++){await solve(a);await tap(a,'next')}
   assert.match(await a.locator('#summaryScore').innerText(),/6 \/ 6 題 · 首次答對 6 題/);
   await tap(b,'hint');
   assert.equal((await storage(b)).units.daily.records.filter(r=>r.completed).length,6);
   await tap(b,'homeFromPractice');await start(b,'restaurant');
   assert.equal((await storage(b)).units.restaurant.records[0].hintLevel,2);
   // Same unit, simultaneous stale mutations. One edit may win; the other must not overwrite it.
   await tap(a,'homeFromSummary');await start(a,'restaurant');
   const expected=await a.evaluate(()=>roundToken(data.units.restaurant));
   await Promise.all([a.evaluate(expected=>changeRound(current,r=>{r.records[0].hintLevel=3;r.records[0].answerRevealed=true;return r},null,{expected}),expected),b.evaluate(expected=>changeRound(current,r=>{r.records[0].selected.push(0);return r},null,{expected}),expected)]);
   s=await storage(a);
   assert.notEqual(s.units.restaurant.records[0].hintLevel===3,s.units.restaurant.records[0].selected.includes(0),'exactly one stale-snapshot mutation wins');
   assert.equal(s.units.daily.records.filter(r=>r.completed).length,6);
   // Confirm reset only after latest check; unrelated records are byte-for-byte stable.
   await a.reload();const before=JSON.stringify((await storage(a)).units.restaurant);
   await a.locator('#heading-daily').locator('..').getByRole('button',{name:'再練一次'}).click();
   await a.getByRole('button',{name:'確認重練'}).click();await settle(a);
   assert.equal(JSON.stringify((await storage(a)).units.restaurant),before);
   await b.reload();assert.match(await b.locator('#heading-daily').locator('..').innerText(),/0 \/ 6 題完成/);
   assert.equal(errors.length,0,errors.join('\n'));
   console.log('PASS two same-origin tabs, isolation, simultaneous writes, reload, reset, '+(fallback?'IndexedDB lock':'Web Locks'));
   await c.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
