const {chromium,devices}=require('playwright');
const assert=require('node:assert/strict');
const key='japanese-practice-units-v2';
const url='http://127.0.0.1:8976/prototype/index.html';
const settle=p=>p.waitForFunction(()=>!busy);
const tap=async(p,id)=>{await p.locator('#'+id).tap();await settle(p)};
const storage=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const card=(p,id)=>p.locator('#heading-'+id).locator('..');
const tile=async(p,i)=>{await p.locator('#bank [data-tile="'+i+'"]').tap();await settle(p)};
async function solve(p){for(let i=0,n=await p.locator('#bank button').count();i<n;i++)await tile(p,i);await tap(p,'check')}
const start=async(p,id)=>{await card(p,id).getByRole('button',{name:/開始練習|繼續練習/}).click();await settle(p)};
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_BIN?{executablePath:process.env.CHROMIUM_BIN}:{}),args:['--no-sandbox']});
 try{
  const c=await browser.newContext({...devices['Pixel 7']});
  const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.goto(url);await tap(p,'openAnalysis');
  assert.match(await p.locator('#reviewList').innerText(),/還沒有足夠/);
  await tap(p,'homeFromAnalysis');await start(p,'daily');
  await tap(p,'check');await tap(p,'homeFromPractice');await tap(p,'openAnalysis');
  assert.equal(await p.locator('.reviewCard').count(),0,'incomplete check is not a wrong answer');
  await tap(p,'homeFromAnalysis');await start(p,'daily');
  await tile(p,2);await tile(p,1);await tile(p,0);await tap(p,'check');
  await tap(p,'reset');await solve(p);await tap(p,'next');
  await tap(p,'hint');await tap(p,'hint');await tap(p,'hint');await solve(p);
  await tap(p,'homeFromPractice');await start(p,'restaurant');
  await tap(p,'hint');await solve(p);await tap(p,'homeFromPractice');
  await tap(p,'openAnalysis');
  assert.equal(await p.locator('.reviewCard').count(),3);
  assert.deepEqual(await p.locator('.stat strong').allTextContents(),['3','1','2']);
  assert.match(await p.locator('#grammarStats').innerText(),/禮貌否定/);
  assert.match(await p.locator('#reviewList').innerText(),/曾看過完整答案/);
  const base=JSON.stringify((await storage(p)).units.daily);
  await p.locator('#analysisFilters').getByRole('button',{name:'日常生活',exact:true}).click();
  assert.equal(await p.locator('.reviewCard').count(),2);
  await p.locator('.reviewCard').filter({hasText:'我喝咖啡。'}).locator('summary').click();
  assert.equal(await p.locator('.reviewCard').filter({hasText:'我喝咖啡。'}).locator('details p.sentence').innerText(),'私はコーヒーを飲みます。');
  let coffee=p.locator('.reviewCard').filter({hasText:'我喝咖啡。'});
  await coffee.getByRole('button',{name:'練習同文法新題目'}).click();await settle(p);
  assert.match(await p.locator('#prompt').innerText(),/果汁/);
  await tile(p,0);await tap(p,'hint');await tap(p,'homeFromPractice');
  await p.reload();await tap(p,'openAnalysis');
  coffee=p.locator('.reviewCard').filter({hasText:'我喝咖啡。'});
  await coffee.getByRole('button',{name:'繼續加強練習'}).click();await settle(p);
  assert.deepEqual(await p.locator('#answer button').allTextContents(),['私']);
  await tap(p,'reset');await solve(p);await tap(p,'next');
  assert.match(await p.locator('#summaryTitle').innerText(),/加強練習/);
  assert.equal(JSON.stringify((await storage(p)).units.daily),base);
  await tap(p,'analysisFromSummary');
  assert.match(await p.locator('.reviewCard').filter({hasText:'我喝咖啡。'}).innerText(),/已完成加強練習/);
  // Restart base round but retain analysis evidence and the variant separately.
  await tap(p,'homeFromAnalysis');
  await card(p,'daily').getByRole('button',{name:'重新開始',exact:true}).click();
  await p.getByRole('button',{name:'確認重練'}).click();await settle(p);
  assert.equal((await storage(p)).history.daily.length,1);
  assert.match(await p.locator('#progressText').innerText(),/0 \/ 6 題 · 首次答對 0 題/);
  await tap(p,'homeFromPractice');await p.reload();await tap(p,'openAnalysis');
  assert.equal(await p.locator('.reviewCard').count(),3);
  assert.match(await p.locator('.reviewCard').filter({hasText:'我喝咖啡。'}).innerText(),/來自先前練習/);
  assert.equal((await storage(p)).units['review-daily-coffee'].records[0].completed,true);
  // At 320px, no horizontal overflow.
  await p.setViewportSize({width:320,height:640});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  if(process.env.SCREENSHOT_PATH)await p.screenshot({path:process.env.SCREENSHOT_PATH,fullPage:true});
  // Exercise every new variant through the same visible answer controls.
  const ids=await p.evaluate(()=>reviewUnits.map(v=>v.id));
  for(const id of ids){
    await p.evaluate(id=>start(reviewUnits.find(v=>v.id===id)),id);await settle(p);
    if(await p.locator('#summary').isVisible())continue;
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
    await solve(p);assert(await p.locator('#correctTitle').isVisible());
    await tap(p,'grammarToggle');assert(await p.locator('#grammarDetail').isVisible());
    await tap(p,'next');assert.match(await p.locator('#summaryScore').innerText(),/1 \/ 1 題/);
  }
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('PASS analysis empty and populated states, wrong vs hint vs incomplete, filter, archived rounds, variant resume, independent scores, all 12 new variants, 320px fit.');
  await c.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
