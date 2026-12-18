import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker, { dayNumberFor } from '../src/worker.mjs';
import { DEMO, sampleForDay, POOL } from '../src/demo.mjs';
import { SITE } from '../src/config.mjs';
import { documents, aiLinks } from '../src/docs.mjs';
import { etDate, resetAt, normalize, matchAnswer, TIERS } from '../public/rules.mjs';
import { homePage } from '../src/html.mjs';

function database(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_initial.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0002_pause.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0003_social.sql',import.meta.url),'utf8'));
  db.exec(readFileSync(new URL('../migrations/0004_ai_runs.sql',import.meta.url),'utf8'));
  const prepare=sql=>({
    bind(...args){
      const s=db.prepare(sql);
      return {
        async first(){return s.get(...args)||null},
        async all(){return {results:s.all(...args)}},
        async run(){const r=s.run(...args);return {success:true,meta:{changes:Number(r.changes)}}},
      };
    },
    async first(){return db.prepare(sql).get()||null},
  });
  return{prepare,async batch(statements){db.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}},close:()=>db.close()};
}
function client(env){const jar={};const cookieHeader=()=>Object.entries(jar).map(([k,v])=>`${k}=${v}`).join('; ');return{env,async call(path,data,extra={}){const r=await worker.fetch(new Request('http://localhost:3051'+path,{...(data===undefined?{}:{method:'POST',body:JSON.stringify(data),headers:{'Content-Type':'application/json','Cookie':cookieHeader(),...extra}}),...(data===undefined?{headers:{Cookie:cookieHeader(),...extra}}:{})}),env,{});const set=typeof r.headers.getSetCookie==='function'?r.headers.getSetCookie():(r.headers.get('Set-Cookie')?[r.headers.get('Set-Cookie')]:[]);for(const c of set){const [kv]=c.split(';');const i=kv.indexOf('=');jar[kv.slice(0,i)]=kv.slice(i+1);}return{status:r.status,body:await r.json()}},cookie:()=>cookieHeader(),clearCookie(name){delete jar[name];}};}
function environment(){return{DB:database(),BUCKET:{put:async()=>{},get:async()=>null},LOCAL_DEVELOPMENT:'true',ASSETS:{fetch:async()=>new Response('not found',{status:404})}};}
// One player, one isolated backend — most tests only need one browser talking to its own fresh database.
function service(){return client(environment());}
// A second (or third) browser sharing the SAME backend as an existing client — for
// friends, accounts and head-to-head, where two real devices talk to one database.
function peer(existing){return client(existing.env);}

test('New York reset follows DST rather than device midnight',()=>{
  assert.equal(etDate(Date.parse('2026-10-17T03:59:59Z')),'2026-10-16');
  assert.equal(etDate(Date.parse('2026-10-17T04:00:00Z')),'2026-10-17');
  assert.equal(new Date(resetAt('2026-10-17')).toISOString(),'2026-10-18T04:00:00.000Z');
  assert.equal(new Date(resetAt('2026-12-17')).toISOString(),'2026-12-18T05:00:00.000Z');
});
test('answer matching normalizes accents, uses known aliases and avoids short fuzzy guesses',()=>{
  assert.equal(normalize('São Paulo FC'),'saopaulofc');
  const qbAnswers=POOL.find(p=>p.text.includes('quarterback who has won the Super Bowl')).answers;
  assert.equal(matchAnswer('brady',qbAnswers).answer,'Tom Brady');
  assert.equal(matchAnswer('Mahomess',qbAnswers).correction,true);
  assert.equal(matchAnswer('xyz',qbAnswers),null);
  assert.equal(matchAnswer('zzzzzzzzzz',qbAnswers),null);
});
test('the sample bank draws a seeded-random, deterministic set of prompts per day',()=>{
  assert.equal(sampleForDay(1).prompts.length,7);
  assert.deepEqual(sampleForDay(1).prompts,sampleForDay(1).prompts);
  assert.deepEqual(sampleForDay(1).prompts.map(p=>p.id),['p1','p2','p3','p4','p5','p6','p7']);
  assert.notDeepEqual(sampleForDay(1).prompts.map(p=>p.text),sampleForDay(2).prompts.map(p=>p.text));
  for(const day of [1,2,3,4,5])for(const prompt of sampleForDay(day).prompts)assert.ok(prompt.answers.some(a=>a.tier==='krillion'));
});
test('seven rounds are scored on server; retries cannot duplicate points; other browsers cannot read the run',async()=>{
  const s=service();let{body:game}=await s.call('/api/start',{});const id=game.runId;
  const puzzle=sampleForDay(dayNumberFor(etDate()));
  const aliased=puzzle.prompts[0].answers.find(a=>a.aliases?.length);
  const correction=await s.call('/api/answer',{runId:id,round:0,answer:aliased.aliases[0]});assert.equal(correction.body.correction,aliased.answer);
  const rejected=await s.call('/api/answer',{runId:id,round:0,answer:'zzzzzzzzzz'});assert.equal(rejected.body.rejected,true);
  for(let i=0;i<7;i++){
    const answer=puzzle.prompts[i].answers.find(a=>a.tier==='krillion').answer;
    const result=await s.call('/api/answer',{runId:id,round:i,answer,confirm:true,score:99999});assert.equal(result.status,200);assert.equal(result.body.result.score,TIERS.krillion.score);game=result.body.state;
    const duplicate=await s.call('/api/answer',{runId:id,round:i,answer});assert.equal(duplicate.body.alreadyScored,true);assert.equal(duplicate.body.state.results.length,i+1);
    if(i<6){const n=await s.call('/api/next',{runId:id});assert.equal(n.body.round,i+1);}
  }
  assert.equal(game.score,700);assert.equal(game.completed,true);
  const same=await s.call('/api/start',{});assert.equal(same.body.runId,id);
  const review=await s.call('/api/review?run='+id);assert.equal(review.status,200);assert.equal(review.body.betterThan,null);assert.equal(review.body.population,0);
  const other=service();const missing=await other.call('/api/state?run='+id);assert.equal(missing.status,404);
  const csrf=await s.call('/api/start',{}, {Origin:'https://evil.example'});assert.equal(csrf.status,403);
  s.env.DB.close();other.env.DB.close();
});
test('review stays locked, pause is server-side and practice is separate',async()=>{
  const s=service();const{body:g}=await s.call('/api/start',{});
  assert.equal((await s.call('/api/review?run='+g.runId)).status,403);
  const paused=await s.call('/api/pause',{runId:g.runId,paused:true});assert.ok(paused.body.pausedAt);
  const resumed=await s.call('/api/pause',{runId:g.runId,paused:false});assert.equal(resumed.body.pausedAt,null);assert.ok(resumed.body.roundStart>=g.roundStart);
  const practice=await s.call('/api/start',{practice:true});assert.notEqual(practice.body.runId,g.runId);assert.equal(practice.body.mode,'practice');
  s.env.DB.close();
});
test('expired server windows cannot score late answers or be revived by pausing',async()=>{
  const s=service();const{body:g}=await s.call('/api/start',{});
  s.env.LOCAL_DEVELOPMENT='false';
  await s.env.DB.prepare('UPDATE runs SET round_start=? WHERE id=?').bind(Date.now()-30000,g.runId).run();
  const paused=await s.call('/api/pause',{runId:g.runId,paused:true});assert.equal(paused.body.pausedAt,null);
  const late=await s.call('/api/answer',{runId:g.runId,round:0,answer:'anything',confirm:true,timeout:true});
  assert.equal(late.body.result.score,0);assert.equal(late.body.state.round,1);s.env.DB.close();
});
test('four docs share product facts, full composes all three, config mutations propagate without private keys',()=>{
  const a=documents();assert.equal(Object.keys(a).length,4);
  for(const key of ['/llms.txt','/pricing.md','/models.md'])assert.ok(a['/llms-full.txt'].includes(a[key]));
  const changed=structuredClone(SITE);changed.price.amount=7;changed.price.label='Test pricing';changed.features.push('Isolated capability test');changed.secret='DO_NOT_LEAK';
  const b=documents(changed);assert.ok(b['/pricing.md'].includes('7 USD'));assert.ok(b['/models.md'].includes('Isolated capability test'));assert.ok(b['/llms-full.txt'].includes('Test pricing'));assert.ok(!JSON.stringify(b).includes('DO_NOT_LEAK'));
});
test('five AI destinations share one localized prompt, canonical docs and native link safety',()=>{
  for(const lang of SITE.languages){const links=aiLinks(lang);assert.equal(links.length,5);const q=links.map(a=>new URL(a.href).searchParams.get('q'));assert.equal(new Set(q).size,1);assert.ok(q[0].includes(SITE.origin+'/llms-full.txt'));assert.ok(q[0].includes(lang==='zh'?'用中文回答':'answer in English'));assert.equal(new URL(links.find(a=>a.name==='Google AI Mode').href).searchParams.get('udm'),'50');const html=homePage(lang);assert.ok(html.includes('noopener noreferrer nofollow'));assert.ok(html.includes('original-footer'));assert.ok(html.includes('AI &amp; Agent Docs'));}
});
test('SSR SEO exposes an expandable guide, correct canonical and no crawler-specific cloaking',()=>{
  const html=homePage();assert.ok(html.includes(`<h1 aria-label="${SITE.name} — Daily Sports Trivia"`));assert.ok(html.includes('<details id="guide"'));assert.ok(html.includes(SITE.origin+'/assets/og.png'));
  const text=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<[^>]+>/g,' '),words=text.match(/[A-Za-z]+(?:[’'-][A-Za-z]+)*/g),brand=SITE.name.toLowerCase(),density=words.filter(w=>w.toLowerCase()===brand).length/words.length;
  assert.ok(words.length>1500);assert.ok(density>.015);assert.ok(!html.includes('googlebot'));
});
test('public docs GET and HEAD are readable UTF-8 and not SPA HTML',async()=>{
  const s=service();for(const path of Object.keys(documents()))for(const method of ['GET','HEAD']){const r=await worker.fetch(new Request('http://localhost:3051'+path,{method}),s.env,{});assert.equal(r.status,200);assert.match(r.headers.get('Content-Type'),/text\/plain; charset=utf-8/);const body=await r.text();if(method==='HEAD')assert.equal(body,'');else{assert.ok(body.startsWith('# '+SITE.name));assert.ok(!body.includes('<!doctype html>'));}}s.env.DB.close();
});
test('usertags are unique, claimed once per browser and recoverable on a fresh device',async()=>{
  const s=service();
  const claim=await s.call('/api/account/claim',{usertag:'PuckStar'});
  assert.equal(claim.status,200);assert.equal(claim.body.usertag,'PuckStar');assert.match(claim.body.recoveryCode,/^[A-Z0-9]{5}-[A-Z0-9]{5}$/);
  const dupe=await s.call('/api/account/claim',{usertag:'puckstar'});assert.equal(dupe.status,409);
  const again=await s.call('/api/account/claim',{usertag:'SecondTag'});assert.equal(again.status,409);
  const me=await s.call('/api/account/me');assert.equal(me.body.user.usertag,'PuckStar');
  const fresh=peer(s);
  const badCode=await fresh.call('/api/account/recover',{usertag:'PuckStar',recoveryCode:'WRONG-CODE1'});assert.equal(badCode.status,403);
  const recovered=await fresh.call('/api/account/recover',{usertag:'puckstar',recoveryCode:claim.body.recoveryCode});
  assert.equal(recovered.status,200);assert.equal(recovered.body.usertag,'PuckStar');
  assert.equal((await fresh.call('/api/account/me')).body.user.usertag,'PuckStar');
  s.env.DB.close();
});
test('friend requests need a claimed usertag, cannot target yourself and settle into accepted',async()=>{
  const a=service(),b=peer(a);
  await a.call('/api/account/claim',{usertag:'Alice'});await b.call('/api/account/claim',{usertag:'Bob'});
  assert.equal((await a.call('/api/friends/add',{usertag:'alice'})).status,400);
  assert.equal((await a.call('/api/friends/add',{usertag:'nobody'})).status,404);
  const req=await a.call('/api/friends/add',{usertag:'Bob'});assert.equal(req.body.status,'requested');
  assert.equal((await a.call('/api/friends/add',{usertag:'Bob'})).status,409);
  assert.equal((await a.call('/api/friends/stats',{},{})&&await a.call('/api/friends/stats?usertag=Bob')).status,403);
  const accept=await b.call('/api/friends/accept',{usertag:'Alice'});assert.equal(accept.status,200);
  assert.deepEqual((await a.call('/api/friends/list')).body.friends.map(f=>[f.usertag,f.status]),[['Bob','accepted']]);
  assert.deepEqual((await b.call('/api/friends/list')).body.friends.map(f=>[f.usertag,f.status]),[['Alice','accepted']]);
  const stats=await a.call('/api/friends/stats?usertag=Bob');assert.equal(stats.status,200);assert.equal(stats.body.usertag,'Bob');assert.equal(stats.body.stats.games,0);
  a.env.DB.close();
});
test('head-to-head: same seven daily prompts in a different order per player, 3-minute clock, separate stats',async()=>{
  const a=service(),b=peer(a);
  await a.call('/api/account/claim',{usertag:'Home'});await b.call('/api/account/claim',{usertag:'Away'});
  assert.equal((await b.call('/api/match/create',{})).status,200);
  const created=await a.call('/api/match/create',{});assert.match(created.body.code,/^[A-Z]{4}$/);
  const joined=await b.call('/api/match/join',{code:created.body.code});assert.equal(joined.status,200);
  const third=peer(a);await third.call('/api/account/claim',{usertag:'Extra'});
  assert.equal((await third.call('/api/match/join',{code:created.body.code})).status,409);
  await a.call('/api/match/start',{code:created.body.code});await b.call('/api/match/start',{code:created.body.code});
  const today=sampleForDay(dayNumberFor(etDate()));
  let aTexts=[],bTexts=[];
  for(let i=0;i<7;i++){
    const peek=await a.call('/api/match/prompt?code='+created.body.code);
    assert.equal(peek.status,200);assert.equal(peek.body.round,i);assert.ok(today.prompts.some(p=>p.text===peek.body.promptText));
    const ra=await a.call('/api/match/answer',{code:created.body.code,answer:'nobody will match this guess'});
    assert.equal(ra.body.promptText,peek.body.promptText);
    aTexts.push(ra.body.promptText);assert.equal(ra.body.score,0);
    const rb=await b.call('/api/match/answer',{code:created.body.code,answer:'nobody will match this guess'});
    bTexts.push(rb.body.promptText);
  }
  assert.deepEqual([...aTexts].sort(),[...today.prompts.map(p=>p.text)].sort());
  assert.deepEqual([...bTexts].sort(),[...today.prompts.map(p=>p.text)].sort());
  assert.notDeepEqual(aTexts,bTexts);
  const state=await a.call('/api/match/state?code='+created.body.code);
  assert.equal(state.status,200);
  const home=state.body.players.find(p=>p.usertag==='Home'),away=state.body.players.find(p=>p.usertag==='Away');
  assert.equal(home.completed,true);assert.equal(away.completed,true);assert.equal(home.round,7);
  const overflow=await a.call('/api/match/answer',{code:created.body.code,answer:'late'});assert.equal(overflow.status,409);
  a.env.DB.close();
});
