import { TIERS, BANDS, ROUND_MS, bandFor, shareText, etDate } from './rules.mjs';
import { Ocean } from './ocean.mjs';
import { Sound } from './sound.mjs';
import { DROP_MS, easeInOut, easeOut, iconFor, tierImage, diveChart, distributionChart } from './presentation.mjs';

const $=id=>document.getElementById(id);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const runtime=JSON.parse($('runtime-config').textContent);
const testMode=runtime.local&&new URLSearchParams(location.search).has('test');
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{/* Private browsing can limit storage. */}};
const settings={lowPower:false,colorblind:false,corrections:true,clearRejected:false,shareLink:true,buddy:'puck',...read('ok:settings',{})};
const scene=new Ocean($('ocean'),$('mascot')),sound=new Sound();
let today=null,game=null,phase='intro',busy=false,clockOffset=0,autoSent=false,correction=null,lastTick=-1,review=null,currentScore=0,paused=false,dialogPausePending=null,clockAtServer=0,visualScore=0,scoreAnimation=null,promptExitTimer=null;
const now=()=>Date.now()+clockOffset+clockAtServer;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,testMode?Math.min(ms,40):ms));
const analyticsAllowed=(()=>{try{return location.hostname===new URL(runtime.origin).hostname}catch{return false}})()&&!navigator.webdriver&&!runtime.local;
function track(name,props={}){if(!analyticsAllowed)return;window.plausible?.(name,{props});window.gtag?.('event',name.toLowerCase().replace(/[^a-z0-9_]/g,'_'),props);window.clarity?.('event',name);}
function loadScript(src){const s=document.createElement('script');s.async=true;s.src=src;document.head.append(s);}
if(analyticsAllowed&&runtime.plausible){
  window.plausible=window.plausible||function(){(window.plausible.q=window.plausible.q||[]).push(arguments)};window.plausible.init=function(o){window.plausible.o=o||{}};window.plausible.init();loadScript(runtime.plausible);
  if(runtime.ga4){window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments)};window.gtag('js',new Date());window.gtag('config',runtime.ga4,{anonymize_ip:true});loadScript('https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(runtime.ga4));}
  if(runtime.clarity){window.clarity=window.clarity||function(){(window.clarity.q=window.clarity.q||[]).push(arguments)};loadScript('https://www.clarity.ms/tag/'+encodeURIComponent(runtime.clarity));}
}
async function api(path,data){
  const response=await fetch('/api/'+path,{credentials:'same-origin',cache:'no-store',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),signal:AbortSignal.timeout(15000)});
  const body=await response.json();if(!response.ok)throw new Error(body.error||'The signal is lost. Please retry.');return body;
}
function setPhase(value){const card=$('prompt-card'),exiting=value==='plunge'&&!card.hidden;clearTimeout(promptExitTimer);card.classList.toggle('leaving',exiting);if(exiting)promptExitTimer=setTimeout(()=>{if(phase==='plunge')card.hidden=true;},testMode?40:650);phase=value;if(value!=='answering')document.body.classList.remove('timer-hot');document.body.dataset.phase=value;scene.setPhase(value);$('hero').hidden=false;$('intro').hidden=value!=='intro';card.hidden=!exiting&&!['preview','answering'].includes(value);$('answer-dock').hidden=value!=='answering';$('preview-label').hidden=value!=='preview';$('landing').hidden=value!=='landed';$('next-wrap').hidden=value!=='landed';$('results').hidden=value!=='done';$('falling-answer').hidden=value!=='plunge';$('tier-ladder').hidden=value!=='plunge';}
function applySettings(){scene.lowPower=settings.lowPower;document.body.classList.toggle('low-power',settings.lowPower);document.body.classList.toggle('colorblind',settings.colorblind);document.querySelectorAll('[data-setting]').forEach(input=>input.checked=!!settings[input.dataset.setting]);sound.mute(!!settings.muted);$('mute-btn').setAttribute('aria-pressed',String(!!settings.muted));$('mute-btn').setAttribute('aria-label',settings.muted?'Turn sound on':'Turn sound off');$('mute-btn').innerHTML=`<svg viewBox="0 0 20 16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M2 6h3l4-4v12l-4-4H2z"/>${settings.muted?'<path d="m12 5 5 6m0-6-5 6" stroke="currentColor" stroke-width="2"/>':'<path d="M11 6h2v4h-2zm4-3h2v10h-2z"/>'}</svg>`;$('mascot').dataset.buddy=settings.buddy;const buddy=buddyOptions.find(b=>b.id===settings.buddy)||buddyOptions[0];$('mascot').querySelector('img').src=buddy.src;$('mascot').querySelector('img').alt=buddy.name;syncBuddyGold();}
const buddyOptions=[{id:'puck',name:'The Biscuit',streak:0,src:'/assets/puck.svg'},{id:'schooler',name:'Blade Runner',streak:5,src:'/assets/skate.svg'},{id:'rare',name:'Twine',streak:14,src:'/assets/net.svg'},{id:'deepcut',name:'Old Timer',streak:30,src:'/assets/helmet.svg'},{id:'evil',name:'The Enforcer',streak:45,src:'/assets/evil.svg'}];
applySettings();
function updateHud(){const results=game?.results||[];currentScore=results.reduce((s,r)=>s+r.score,0);$('score').textContent=Math.round(visualScore);$('depth').textContent=Math.round(scene.depth).toLocaleString('en-US')+'ft';$('round-label').textContent=game?(game.completed?'GAME COMPLETE':`PROMPT ${Math.min(7,game.round+1)} OF 7`):'LOCKER ROOM';document.querySelectorAll('#round-dots i').forEach((dot,i)=>{const r=results.find(r=>r.round===i);dot.className=r?'done':i===(game?.round??-1)?'active':'';dot.style.setProperty('--dot-color',r?'#ffd166':'#26364b')});}
function saveRun(){if(!game)return;write('ok:run',{runId:game.runId,date:game.date,mode:game.mode});}
function setGame(value){game=value;clockOffset=0;clockAtServer=typeof game.serverNow==='number'?game.serverNow-Date.now():0;visualScore=game.results.reduce((sum,r)=>sum+r.score,0);saveRun();updateHud();}
async function begin(practice=false){if(busy)return;busy=true;$('start-btn').disabled=true;$('boot-error').hidden=true;await sound.init();try{const response=await api('start',{practice});setGame(response);sound.event('begin');scene.targetActive=1;review=null;if(game.completed){await showResults();return;}if(game.roundStart===null&&game.results.length){const last=game.results.at(-1);showLanding({...last,promptText:game.prompts[last.round]?.text});}else showRound();track('Game Started',{mode:game.mode,day:game.dayNumber});}catch(e){setPhase('intro');$('boot-error').textContent=e.message;$('boot-error').hidden=false;}finally{busy=false;$('start-btn').disabled=false;}}
function showRound(){setPhase('preview');syncBuddyGold();correction=null;autoSent=false;lastTick=-1;$('answer-status').textContent='';$('answer-status').className='answer-status';const p=game.prompts[game.round];$('prompt-number').textContent=`PROMPT ${game.round+1} OF 7`;$('prompt-text').textContent=p.text;$('answer').value=read('ok:draft:'+game.runId+':'+game.round,'');$('answer').disabled=true;$('submit-btn').disabled=true;scene.setDepth(currentScore*10);scene.roundBase=currentScore*10;scene.roundIndex=game.round;scene.round(currentScore*10);tick();}
async function submit(timeout=false){if(!game||busy||!['preview','answering'].includes(phase)||paused)return;const raw=$('answer').value.trim();if(!raw&&!timeout)return;busy=true;$('submit-btn').disabled=true;try{const response=await api('answer',{runId:game.runId,round:game.round,answer:raw,timeout,confirm:correction===raw,previewCorrection:settings.corrections});if(response.rejected){$('answer-status').className='answer-status';$('answer-status').textContent=response.message;sound.event('reject');$('answer').classList.remove('shake');void $('answer').offsetWidth;$('answer').classList.add('shake');if(settings.clearRejected)$('answer').value='';correction=null;}else if(response.correction){correction=response.correction;$('answer-status').className='answer-status correction';$('answer-status').innerHTML=`“${escape(raw)}” → corrects to “${escape(correction)}”<small>submit again to confirm · or edit</small>`;$('answer').value=correction;write('ok:draft:'+game.runId+':'+game.round,correction);}else if(response.alreadyScored){setGame(response.state);if(game.completed)await showResults();else if(game.roundStart===null)showLanding(game.results.at(-1));else showRound();}else{const oldScore=currentScore;setGame(response.state);sound.event('submit');{const rect=$('answer').getBoundingClientRect();for(let i=0;i<12;i++)scene.typeAt(rect.left+Math.random()*rect.width,rect.top+Math.random()*rect.height,1);}track('Answer Scored',{mode:game.mode,round:response.result.round+1,tier:response.result.tier||'miss'});await plunge(response.result,oldScore);}}catch(e){$('answer-status').textContent=e.message;$('answer-status').className='answer-status';}finally{busy=false;if(phase==='answering'){$('submit-btn').disabled=!$('answer').value.trim();$('answer').focus({preventScroll:true});}}}
function animateScore(from,to,gold=false){
  if(scoreAnimation)cancelAnimationFrame(scoreAnimation);
  const started=performance.now(),duration=testMode?60:gold?1100:700;
  const frame=t=>{const p=Math.min(1,(t-started)/duration),e=1-(1-p)**4;visualScore=from+(to-from)*e;scene.depth=visualScore*10;$('score').textContent=Math.round(visualScore);if(p<1)scoreAnimation=requestAnimationFrame(frame);else{visualScore=to;if(gold){$('score').classList.add('slam');setTimeout(()=>$('score').classList.remove('slam'),520);}}};
  scoreAnimation=requestAnimationFrame(frame);
}
async function plunge(result,oldScore){
  setPhase('plunge');document.body.dataset.tier=result.tier||'miss';visualScore=oldScore;updateHud();scene.roundIndex=game.round;
  const fall=$('falling-answer'),ladder=$('tier-ladder');fall.textContent=result.answer?`“${result.answer.toUpperCase()}”`:'';fall.style.color=TIERS[result.tier]?.color||'#7d93b8';fall.style.setProperty('--chip-color',TIERS[result.tier]?.color||'#7d93b8');
  ladder.innerHTML=result.tier?Object.entries(TIERS).map(([id,t])=>`<div class="tier-line" data-tier="${id}" data-score="${t.score}" style="--line-color:${t.color}"><span>${tierImage(id)}${t.name.toUpperCase()} · ${t.score}</span></div>`).join(''):'';
  const duration=testMode?80:DROP_MS[result.tier||'miss'],began=performance.now();let lastPassed=-1;
  if(result.tier)sound.event('sink');else{sound.event('miss');$('game').classList.add('shake');setTimeout(()=>$('game').classList.remove('shake'),500);}
  await new Promise(resolve=>{const frame=t=>{const p=Math.min(1,(t-began)/duration),e=easeInOut(p);scene.drop(oldScore*10,result,p);const sway=result.tier==='plankton'?36*Math.sin(p*7)*(1-.25*p):result.tier==='tooclever'?7*Math.sin(p*42):Math.sin(p*(result.tier==='krillion'?24:16))*(1-p)*(result.tier==='krillion'?26:14);fall.style.left=`calc(50% - 24px + ${sway}px)`;fall.style.rotate=(sway*(result.tier==='plankton'?.55:.4))+'deg';fall.style.top=(scene.layout().height/2-60)+'px';
    const travelled=90+(result.score*10-90)*e;Array.from(ladder.children).forEach((line,i)=>{if(travelled>=Number(line.dataset.score)*10-4&&!line.classList.contains('active')){line.classList.add('active');if(i>lastPassed){sound.event('tier');lastPassed=i;}}});
    if(p<1)requestAnimationFrame(frame);else{scene.cameraDepth=scene.cameraTarget;resolve();}};requestAnimationFrame(frame);});
  showLanding(result,oldScore);
}
function showLanding(result,oldScore=currentScore-result.score){
  setPhase('landed');const tier=TIERS[result.tier];document.body.dataset.tier=result.tier||'miss';document.documentElement.style.setProperty('--tier',tier?.color||'#7d93b8');
  const icon=$('land-icon');icon.hidden=!tier;icon.src='/assets/'+(result.tier==='krillion'?'net':iconFor(result.tier)||'puck')+'.svg';icon.style.visibility='visible';
  $('goal-flash').hidden=result.tier!=='krillion';
  $('land-tier').textContent=tier?.name.toUpperCase()||'NOTHING LANDED';$('land-answer').textContent=result.answer?`“${result.answer}”`:'—';$('land-points').innerHTML=`<b>+${result.score} PTS</b>${result.score?' · drop '+(result.score*10).toLocaleString('en-US')+'ft':''}`;
  $('land-quip').textContent=result.quip||tier?.blurb||(result.rawAnswer?'never made it off the bench.':'the clock beat you to it.');$('next-btn').textContent=game.completed?'FINAL HORN ▲':'NEXT SHIFT ▼';
  if(tier)sound.event(result.tier);scene.target=currentScore*10;scene.roundIndex=game.round;
  if(!scene.fx)scene.fx={tier:result.tier,progress:1};
  scene.moveCamera(currentScore*10+30,testMode?1:500);
  const gold=result.tier==='krillion';visualScore=oldScore;
  if(gold){$('mascot').classList.remove('celebrate');void $('mascot').offsetWidth;$('mascot').classList.add('celebrate');setTimeout(()=>$('mascot').classList.remove('celebrate'),testMode?30:1250);scene.goldLandAt=performance.now();setTimeout(()=>{if(phase!=='landed'||game.results.at(-1)?.round!==result.round)return;syncBuddyGold();scene.burst('#ffd166',42);animateScore(oldScore,currentScore,true);},testMode?20:1000);}else animateScore(oldScore,currentScore);
  if(['rare','tooclever'].includes(result.tier)){$('game').classList.add('shake');setTimeout(()=>$('game').classList.remove('shake'),500);}
  if(result.score>=60){scene.burst(tier.color,result.score===100?36:22);document.querySelector('.flash').style.background=tier.color;document.querySelector('.flash').classList.remove('on');void document.querySelector('.flash').offsetWidth;document.querySelector('.flash').classList.add('on');}
  if(!gold)syncBuddyGold();updateHud();
}
async function next(){if(busy)return;busy=true;try{if(game.completed){sound.event('surface');const duration=Math.min(9000,Math.max(2500,(currentScore*10+30)*3));scene.moveCamera(-45,testMode?1:duration,easeOut);await showResults();return;}sound.event('begin');const data=await api('next',{runId:game.runId});setGame(data);showRound();}catch(e){$('land-quip').textContent=e.message;}finally{busy=false;}}
function syncBuddyGold(){const gold=game?.results.some(r=>r.tier==='krillion');$('mascot').classList.toggle('gold',!!gold);if(settings.buddy==='puck')$('mascot').querySelector('img').src=gold?'/assets/puck-gold.svg':'/assets/puck.svg';}
function historyStats(){const history=read('ok:history',{}),daily=Object.values(history).filter(r=>r.mode==='daily').sort((a,b)=>a.date.localeCompare(b.date));let bestStreak=0,streak=0,last=null;for(const r of daily){streak=last&&Date.parse(r.date)-Date.parse(last)===86400000?streak+1:1;bestStreak=Math.max(bestStreak,streak);last=r.date;}const diff=last?(Date.parse(etDate())-Date.parse(last))/86400000:Infinity;const current=diff<=1?streak:0;return{history,daily,played:daily.length,current,bestStreak,best:Math.max(0,...daily.map(r=>r.score)),average:daily.length?Math.round(daily.reduce((s,r)=>s+r.score,0)/daily.length):0};}
function storeHistory(){const history=read('ok:history',{}),key=game.mode==='daily'?game.date:game.runId;const results=game.results.map(r=>({...r,sport:game.prompts[r.round]?.sport||'other'}));history[key]={date:game.date,dayNumber:game.dayNumber,mode:game.mode,score:currentScore,results};write('ok:history',history);}
function sportStats(history){const bySport={};for(const run of Object.values(history))for(const r of run.results||[]){const key=r.sport||'other';bySport[key]=bySport[key]||{points:0,rounds:0};bySport[key].points+=r.score;bySport[key].rounds+=1;}return Object.entries(bySport).map(([sport,s])=>({sport,average:Math.round(s.points/s.rounds*10)/10,rounds:s.rounds})).sort((a,b)=>b.average-a.average);}
function chart(results){return diveChart(results,escape);}
async function showResults(){setPhase('done');visualScore=currentScore;syncBuddyGold();scene.setDepth(0);review=null;storeHistory();const band=bandFor(currentScore),stats=historyStats();document.documentElement.style.setProperty('--tier',TIERS[band.tier].color);$('results').innerHTML=`<header class="result-header"><span class="result-brand">${runtime.brand.toUpperCase()}</span><span>${game.mode==='practice'?'Unlimited · ':''}Game #${game.dayNumber} complete</span></header><div class="result-score"><strong>${currentScore}</strong><span>-${(currentScore*10).toLocaleString('en-US')}ft</span></div><div class="distribution" id="distribution"><p>Checking the scoresheet…</p></div><p class="rule">SCORING LOG · RARER = DEEPER</p>${chart(game.results)}<p class="rule">THE STANDINGS</p><ul class="band-list">${BANDS.map(b=>`<li class="${b===band?'current':''}">${tierImage(b.tier)}<span class="band-range" style="color:${TIERS[b.tier].color}">${b.min}${b.min===450?'+':'–'+b.max}</span><span>${b.name}. ${b.text}</span></li>`).join('')}</ul><div class="share-actions"><button class="quiet" id="copy-result">Copy result</button>${navigator.share?'<button class="quiet" id="native-share">Share…</button>':''}</div><div class="actions"><button class="quiet" data-action="practice">KEEP PLAYING ∞</button><button class="quiet" data-action="logbook">STAT SHEET ⟲</button><button class="quiet" data-action="guide">GUIDE & DOCS →</button></div><p class="rule">THE BOX SCORE · TAP A ROUND FOR EVERY ANSWER</p><ul class="answer-review">${game.results.map((r,i)=>`<li><button class="review-toggle" aria-expanded="false" data-review="${i}" style="--dot-color:${TIERS[r.tier]?.color||'#43556b'}"><span class="review-number">${i+1}</span><i class="review-dot">${tierImage(r.tier)}</i><span class="review-question">${escape(game.prompts[i].text)}<small>${escape(r.answer||'—')}</small></span><span class="review-points">${r.score}</span><span class="review-sign">+</span></button><div class="review-expanded" hidden></div></li>`).join('')}</ul><p class="rule">STAT SHEET</p><p class="logbook-line">streak ${stats.current} · played ${stats.played} · avg ${stats.average} · best ${stats.best}</p><p class="reset-countdown" id="reset-countdown"></p><form class="suggestion" id="suggestion-form"><label for="suggestion">got an idea for a question? tell us what to ask</label><div><input id="suggestion" placeholder="name a type of pitch…" maxlength="1000"><button class="quiet" type="submit">submit</button></div><p class="muted" id="suggestion-status"></p></form><div><p class="muted">how was that game? 1 = meh · 5 = great</p><div class="rating" role="group" aria-label="Rate your game">${[1,2,3,4,5].map(n=>`<button data-rating="${n}" aria-pressed="false" aria-label="${n} out of 5">${n}</button>`).join('')}</div><p class="muted" id="rating-status"></p></div><footer class="original-footer result-footer"><p>one in a million. Open source. Open ice.</p><nav><a href="${runtime.repository}" target="_blank" rel="noopener noreferrer">GitHub ↗</a><a href="${runtime.repository}/issues" target="_blank" rel="noopener noreferrer">Report a bug</a><a href="/privacy">Privacy</a><a href="/about">About</a><button class="text-button" data-action="guide">AI & Agent Docs</button></nav><p class="independent">An independent game, forked from the OpenKrillion project.</p></footer>`;$('results').scrollTop=0;updateHud();if(!read('ok:completed-event:'+game.runId,false)){track('Game Completed',{mode:game.mode,score:currentScore,day:game.dayNumber});if(analyticsAllowed)write('ok:completed-event:'+game.runId,true);}try{review=await api('review?run='+encodeURIComponent(game.runId));const d=$('distribution');if(phase!=='done')return;if(review.betterThan===null||game.mode!=='daily'){d.innerHTML=distributionChart([],currentScore,0)+`<p>${game.mode==='practice'?'Unlimited mode · your daily score stays unchanged.':`YOUR SCORE · MORE DAILY GAMES NEEDED FOR COMPARISON`}</p>`;}else{d.innerHTML=distributionChart(review.dist,currentScore,review.population)+`<p>BETTER THAN ${review.betterThan}% OF ${review.population} OTHER ${runtime.brand} PLAYERS</p>`;}}catch{$('distribution').innerHTML='<p>Comparison temporarily unavailable. Your score is saved.</p>';}}
function resultText(){let text=shareText(game.dayNumber,game.results);if(!settings.shareLink)text=text.replace(/\nhttps?:\/\/\S+/,'');if(game.mode==='practice')text=text.replace(`${runtime.brand} #`,`${runtime.brand} unlimited #`);return text;}
async function copyResult(button){try{await navigator.clipboard.writeText(resultText());button.textContent='Copied ✓';track('Result Copied',{score:currentScore});setTimeout(()=>button.textContent='Copy result',2200);}catch{button.textContent='Select and copy below';const box=document.createElement('textarea');box.value=resultText();box.readOnly=true;box.style.width='100%';button.parentElement.after(box);box.select();}}
async function expandReview(button){const i=Number(button.dataset.review),box=button.nextElementSibling,open=button.getAttribute('aria-expanded')==='true';button.setAttribute('aria-expanded',String(!open));button.querySelector('.review-sign').textContent=open?'+':'−';box.hidden=open;if(open)return;if(!review){box.innerHTML='<p class="muted">Loading accepted answers…</p>';try{review=await api('review?run='+encodeURIComponent(game.runId));}catch{box.innerHTML='<p class="muted">Could not load answers. Close and try again.</p>';return;}}if(review.ai){box.innerHTML='<p class="muted">This round was generated and graded live by AI — there\'s no fixed answer list to show.</p>';return;}const answers=review.prompts[i].answers,own=game.results[i].answer;box.innerHTML=`${answers.length>30?'<input class="search-answers" aria-label="Search accepted answers" placeholder="search '+answers.length+' answers…">':''}<ul class="review-list">${answers.map(a=>`<li data-answer="${escape(a.answer.toLowerCase())}" style="color:${TIERS[a.tier].color}"><span>${escape(a.answer)}${a.answer===own?'<b class="you">YOU</b>':''}${a.quip?'<small>'+escape(a.quip)+'</small>':''}</span><span>+${a.score}</span></li>`).join('')}</ul>`;}
function openLogbook(){const s=historyStats(),sports=sportStats(s.history);$('logbook-content').innerHTML=`<div class="stats-grid"><div><strong>${s.current}</strong><span>Current streak</span></div><div><strong>${s.bestStreak}</strong><span>Best streak</span></div><div><strong>${s.played}</strong><span>Daily games</span></div><div><strong>${s.best}</strong><span>Best daily score</span></div></div><p class="rule">BY SPORT · STRENGTHS & WEAKNESSES</p><ul class="sport-stats">${sports.map(sp=>`<li><span class="sport-name">${escape(sp.sport)}</span><span class="sport-bar"><i style="width:${Math.min(100,sp.average)}%"></i></span><span class="sport-avg">${sp.average} avg<small>${sp.rounds} rounds</small></span></li>`).join('')||'<li>Play a game to see your sport breakdown.</li>'}</ul><ul class="history-list">${Object.values(s.history).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30).map(r=>`<li><span>${escape(r.date)} <small>${r.mode}</small></span><span>${r.score} pts · ${r.score*10}ft</span></li>`).join('')||'<li>Your next game starts your stat sheet.</li>'}</ul>`;openDialog('logbook-dialog');}
function sportStatsHtml(sports){return `<ul class="sport-stats">${(sports||[]).map(sp=>`<li><span class="sport-name">${escape(sp.sport)}</span><span class="sport-bar"><i style="width:${Math.min(100,sp.average)}%"></i></span><span class="sport-avg">${sp.average} avg<small>${sp.rounds} rounds</small></span></li>`).join('')||'<li>Play a game to see a sport breakdown.</li>'}</ul>`;}
let account=null;
async function refreshAccount(){try{account=(await api('account/me')).user;}catch{account=null;}return account;}
async function openAccount(){openDialog('account-dialog');await refreshAccount();renderAccount();}
function renderAccount(){
  const box=$('account-content');
  if(!account){
    box.innerHTML=`<p class="muted">Claim a usertag to add friends, compare stats and play head-to-head. No email needed — just a usertag and a one-time recovery code to sign back in on another device.</p>
    <form id="claim-form"><label class="sr-only" for="claim-usertag">Usertag</label><input id="claim-usertag" placeholder="pick a usertag (3-20 letters/numbers)" maxlength="20" autocomplete="off"><button type="submit">Claim</button></form>
    <p id="claim-status" class="error" hidden></p>
    <p class="rule">ALREADY HAVE ONE?</p>
    <form id="recover-form"><input id="recover-usertag" placeholder="usertag" maxlength="20" autocomplete="off"><input id="recover-code" placeholder="recovery code" maxlength="11" autocomplete="off"><button type="submit">Sign in</button></form>
    <p id="recover-status" class="error" hidden></p>`;
    return;
  }
  box.innerHTML=`<p class="eyebrow">SIGNED IN AS</p><h3>@${escape(account.usertag)}</h3>
   <p class="rule">YOUR STATS BY SPORT</p>${sportStatsHtml(account.stats.sports)}
   <p class="rule">FRIENDS</p>
   <form id="friend-form"><input id="friend-usertag" placeholder="add by usertag" maxlength="20" autocomplete="off"><button type="submit">Add</button></form>
   <p id="friend-status" class="muted" hidden></p>
   <ul id="friend-list" class="friend-list"><li class="muted">Loading…</li></ul>`;
  void renderFriends();
}
async function renderFriends(){
  const list=$('friend-list');
  try{
    const {friends}=await api('friends/list');
    list.innerHTML=friends.length?friends.map(f=>`<li><span>@${escape(f.usertag)}</span><span class="friend-actions">${f.status==='incoming'?`<button data-accept-friend="${escape(f.usertag)}">accept</button>`:f.status==='requested'?'<small class="muted">requested</small>':`<button data-view-friend="${escape(f.usertag)}">stats</button>`}</span></li><li class="friend-detail" data-detail-for="${escape(f.usertag)}" hidden></li>`).join(''):'<li class="muted">No friends yet.</li>';
  }catch(e){list.innerHTML=`<li class="error">${escape(e.message)}</li>`;}
}
async function claimUsertag(tag){
  const status=$('claim-status');status.hidden=true;
  try{
    const res=await api('account/claim',{usertag:tag});
    $('account-content').innerHTML=`<p class="eyebrow">SAVE THIS RECOVERY CODE</p><h3 class="recovery-code">${escape(res.recoveryCode)}</h3><p class="muted">This is the only time it's shown. Write it down — it's how you sign in to @${escape(res.usertag)} on another device. Anyone who has your code can sign in as you, so keep it private.</p><button id="recovery-ack" class="begin-btn">I saved it ↓</button>`;
    $('recovery-ack').addEventListener('click',async()=>{await refreshAccount();renderAccount();});
    track('Usertag Claimed');
  }catch(e){status.textContent=e.message;status.hidden=false;}
}
async function recoverAccount(tag,code){
  const status=$('recover-status');status.hidden=true;
  try{await api('account/recover',{usertag:tag,recoveryCode:code});await refreshAccount();renderAccount();}
  catch(e){status.textContent=e.message;status.hidden=false;}
}
let h2h=null,h2hClock=null;
async function openHeadToHead(){openDialog('h2h-dialog');await refreshAccount();renderH2hLobby();}
function renderH2hLobby(){
  const box=$('h2h-content');
  if(!account){box.innerHTML=`<p class="muted">Claim a usertag first to play head-to-head.</p><button class="quiet" id="h2h-to-account">Claim a usertag →</button>`;return;}
  box.innerHTML=`<button id="h2h-create" class="begin-btn">Create a match</button>
   <p class="rule">OR JOIN A CODE</p>
   <form id="h2h-join-form"><input id="h2h-join-code" placeholder="4-letter code" maxlength="4" autocomplete="off" style="text-transform:uppercase"><button type="submit">Join</button></form>
   <p id="h2h-lobby-status" class="error" hidden></p>`;
}
function renderH2hWaiting(code){
  $('h2h-content').innerHTML=`<p class="eyebrow">MATCH CODE</p><h3 class="recovery-code">${escape(code)}</h3><p class="muted">Share this code with your opponent. Your own 3-minute clock only starts once you hit start — they can join and start whenever they're ready.</p><button id="h2h-begin" class="begin-btn">Start my 3 minutes ▼</button>`;
  $('h2h-begin').addEventListener('click',()=>void startH2h(code));
}
async function startH2h(code){
  try{await api('match/start',{code});h2h={code,finished:false};await h2hNextPrompt();}
  catch(e){$('h2h-content').innerHTML=`<p class="error">${escape(e.message)}</p>`;}
}
function stopH2hClock(){if(h2hClock){clearInterval(h2hClock);h2hClock=null;}}
async function h2hNextPrompt(){
  if(!h2h)return;
  let state;try{state=await api('match/prompt?code='+encodeURIComponent(h2h.code));}catch(e){$('h2h-content').innerHTML=`<p class="error">${escape(e.message)}</p>`;return;}
  if(state.completed){h2h.finished=true;stopH2hClock();await showH2hResults();return;}
  $('h2h-content').innerHTML=`<div class="h2h-timer"><div id="h2h-timebar" class="h2h-timebar"></div></div><p id="h2h-timeleft" class="muted"></p><p class="eyebrow">PROMPT ${state.round+1} OF 7</p><h2>${escape(state.promptText)}</h2><form id="h2h-answer-form" autocomplete="off"><input id="h2h-answer" placeholder="type one answer…" maxlength="256" autocomplete="off" autocapitalize="none" spellcheck="false"><button type="submit">SHOOT</button></form><p id="h2h-feedback" class="muted"></p>`;
  h2h.deadline=Date.now()+state.timeLeftMs;
  $('h2h-answer-form').addEventListener('submit',e=>{e.preventDefault();void h2hSubmit();});
  $('h2h-answer').focus();
  stopH2hClock();
  h2hClock=setInterval(()=>{
    const left=Math.max(0,(h2h?.deadline||0)-Date.now());
    const bar=$('h2h-timebar'),label=$('h2h-timeleft');
    if(bar)bar.style.width=Math.max(0,left/180000*100)+'%';
    if(label)label.textContent=Math.ceil(left/1000)+'s left in your 3 minutes';
    if(left<=0){stopH2hClock();void h2hSubmit(true);}
  },200);
}
async function h2hSubmit(timeUp=false){
  if(!h2h||h2h.finished)return;
  stopH2hClock();
  const answer=timeUp?'':($('h2h-answer')?.value||'');
  const feedback=$('h2h-feedback');if(feedback)feedback.textContent='…';
  try{
    const result=await api('match/answer',{code:h2h.code,answer});
    if(result.timeUp){h2h.finished=true;await showH2hResults();return;}
    if(feedback)feedback.textContent=result.answer?`${result.answer} — +${result.score} (${TIERS[result.tier]?.name||result.tier})`:'no match — 0 points';
    if(result.completed){h2h.finished=true;await wait(600);await showH2hResults();return;}
    await wait(500);await h2hNextPrompt();
  }catch(e){if(feedback)feedback.textContent=e.message;}
}
async function showH2hResults(){
  let state;try{state=await api('match/state?code='+encodeURIComponent(h2h.code));}catch(e){$('h2h-content').innerHTML=`<p class="error">${escape(e.message)}</p>`;return;}
  const me=state.players.find(p=>p.you),opp=state.players.find(p=>!p.you);
  $('h2h-content').innerHTML=`<p class="eyebrow">MATCH ${state.players.every(p=>p.completed)?'COMPLETE':'IN PROGRESS'}</p><div class="stats-grid"><div><strong>${me?.score??0}</strong><span>You</span></div><div><strong>${opp?opp.score:'—'}</strong><span>${opp?'@'+escape(opp.usertag):'waiting for opponent'}</span></div></div>${opp&&!opp.completed?`<p class="muted">@${escape(opp.usertag)} is still playing (round ${opp.round}/7). <button class="quiet" id="h2h-refresh">Refresh</button></p>`:''}<button class="quiet" id="h2h-again">Back to head-to-head menu</button>`;
  $('h2h-refresh')?.addEventListener('click',()=>void showH2hResults());
  $('h2h-again').addEventListener('click',()=>{h2h=null;renderH2hLobby();});
  track('Head To Head Completed');
}
function openWardrobe(){const best=historyStats().bestStreak;$('buddy-list').innerHTML=buddyOptions.map(b=>`<button data-buddy="${b.id}" aria-pressed="${settings.buddy===b.id}" ${best<b.streak?'disabled':''}><img src="${b.src}" alt=""><span>${b.name}</span><small>${best>=b.streak?'Earned':b.streak+'-day streak'}</small></button>`).join('');openDialog('wardrobe-dialog');}
async function pauseGame(){if(!game||!['preview','answering'].includes(phase)||paused)return;paused=true;try{dialogPausePending=api('pause',{runId:game.runId,paused:true});setGame(await dialogPausePending);}catch{paused=false;}finally{dialogPausePending=null;}}
async function resumeGame(){if(document.querySelector('dialog[open]')||$('guide').open||!paused)return;const rid=game.runId;try{if(dialogPausePending)await dialogPausePending;const resumed=await api('pause',{runId:rid,paused:false});if(game.runId===rid)setGame(resumed);paused=false;tick();}catch{$('answer-status').textContent='Could not resume. Reopen the menu and try again.';}}
function openDialog(id){document.querySelectorAll('dialog[open]').forEach(d=>d.close());$(id).showModal();void pauseGame();}
function openGuide(){document.querySelectorAll('dialog[open]').forEach(d=>d.close());$('guide').open=true;void pauseGame();track('Guide Opened');}
function closeGuide(){$('guide').open=false;void resumeGame();}
function doAction(action){document.querySelectorAll('dialog[open]').forEach(d=>d.close());if(action==='daily'){if(game?.mode==='daily'){if(game.completed)void showResults();else if(game.roundStart===null)showLanding(game.results.at(-1));else showRound();}else void begin(false);}if(action==='practice')void begin(true);if(action==='guide')openGuide();if(action==='settings')openDialog('settings-dialog');if(action==='logbook')openLogbook();if(action==='account')void openAccount();if(action==='headtohead')void openHeadToHead();}
function tick(){if(game&&['preview','answering'].includes(phase)&&!paused){const remaining=game.roundStart+ROUND_MS-now();if(now()<game.roundStart){const count=Math.max(1,Math.ceil((game.roundStart-now())/1000));$('preview-label').textContent=`descending · the clock starts in ${count}`;$('timer-number').textContent=count;document.documentElement.style.setProperty('--time',1);}else{if(phase==='preview'){setPhase('answering');$('answer').disabled=false;$('preview-label').textContent='';$('answer').focus({preventScroll:true});}$('submit-btn').disabled=busy||!$('answer').value.trim();const seconds=Math.max(0,Math.ceil(remaining/1000));document.body.classList.toggle('timer-hot',remaining<=3050);$('timer-number').textContent=seconds;document.documentElement.style.setProperty('--time',Math.max(0,remaining/ROUND_MS));document.documentElement.style.setProperty('--urgency',seconds<=3&&!scene.reduced?(1-seconds/4)*(.35+Math.sin(Date.now()*.012)*.2):0);if(seconds>0&&seconds<=3&&seconds!==lastTick){sound.event('tick');lastTick=seconds;}if(remaining<=0&&!autoSent&&!busy){autoSent=true;void submit(true);}}}else document.documentElement.style.setProperty('--urgency',0);if($('reset-countdown')&&game){const d=Math.max(0,(game.resetsAt-Date.now())/1000),h=Math.floor(d/3600),m=Math.floor(d%3600/60),s=Math.floor(d%60);$('reset-countdown').textContent=`next dive in ${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;}if(game)$('depth').textContent=Math.round(scene.depth).toLocaleString('en-US')+'ft';}
$('start-btn').addEventListener('click',()=>begin(false));$('practice-btn').addEventListener('click',()=>begin(true));$('menu-btn').addEventListener('click',()=>openDialog('menu-dialog'));$('settings-btn').addEventListener('click',()=>openDialog('settings-dialog'));$('wardrobe-btn').addEventListener('click',openWardrobe);$('logbook-btn').addEventListener('click',openLogbook);$('guide-btn').addEventListener('click',openGuide);$('guide-link').addEventListener('click',openGuide);$('close-guide').addEventListener('click',closeGuide);$('guide').addEventListener('toggle',()=>{$('guide').open?void pauseGame():void resumeGame()});$('next-btn').addEventListener('click',next);
$('mute-btn').addEventListener('click',async()=>{await sound.init();settings.muted=!settings.muted;write('ok:settings',settings);applySettings();});$('mascot').addEventListener('click',async()=>{await sound.init();sound.event('blub');$('mascot').classList.remove('poked');void $('mascot').offsetWidth;$('mascot').classList.add('poked');setTimeout(()=>$('mascot').classList.remove('poked'),1000)});
$('answer-form').addEventListener('submit',e=>{e.preventDefault();void submit(false)});$('answer').addEventListener('input',()=>{const r=$('answer').getBoundingClientRect();scene.typeAt(r.left+14+Math.min(11*$('answer').value.length,r.width-28),r.top+5);write('ok:draft:'+game.runId+':'+game.round,$('answer').value);if(correction!==$('answer').value){correction=null;$('answer-status').textContent=''}tick()});
document.addEventListener('click',e=>{const close=e.target.closest('[data-close]');if(close)close.closest('dialog').close();const action=e.target.closest('[data-action]');if(action)doAction(action.dataset.action);const r=e.target.closest('[data-review]');if(r)void expandReview(r);const copy=e.target.closest('#copy-result');if(copy)void copyResult(copy);if(e.target.closest('#native-share'))navigator.share?.({text:resultText()}).catch(()=>{});const buddy=e.target.closest('[data-buddy]');if(buddy){settings.buddy=buddy.dataset.buddy;write('ok:settings',settings);applySettings();openWardrobe()}const rating=e.target.closest('[data-rating]');if(rating){api('feedback',{kind:'rating',text:rating.dataset.rating}).then(()=>{document.querySelectorAll('[data-rating]').forEach(b=>b.setAttribute('aria-pressed',String(b===rating)));$('rating-status').textContent='Thanks for the feedback.'}).catch(err=>$('rating-status').textContent=err.message)}
if(e.target.id==='h2h-to-account'){openDialog('account-dialog');void openAccount();}
if(e.target.id==='h2h-create'){$('h2h-content').innerHTML='<p class="muted">Creating…</p>';api('match/create',{}).then(res=>renderH2hWaiting(res.code)).catch(err=>{$('h2h-content').innerHTML=`<p class="error">${escape(err.message)}</p>`;});}
const acceptFriend=e.target.closest('[data-accept-friend]');if(acceptFriend){acceptFriend.disabled=true;api('friends/accept',{usertag:acceptFriend.dataset.acceptFriend}).then(()=>renderFriends()).catch(err=>{$('friend-status').textContent=err.message;$('friend-status').hidden=false;});}
const viewFriend=e.target.closest('[data-view-friend]');if(viewFriend){const detail=document.querySelector(`[data-detail-for="${CSS.escape(viewFriend.dataset.viewFriend)}"]`);if(detail&&!detail.hidden){detail.hidden=true;}else if(detail){detail.hidden=false;detail.innerHTML='<p class="muted">Loading…</p>';api('friends/stats?usertag='+encodeURIComponent(viewFriend.dataset.viewFriend)).then(res=>detail.innerHTML=sportStatsHtml(res.stats.sports)).catch(err=>detail.innerHTML=`<p class="error">${escape(err.message)}</p>`);}}
});
document.addEventListener('change',e=>{if(e.target.matches('[data-setting]')){settings[e.target.dataset.setting]=e.target.checked;write('ok:settings',settings);applySettings()}});
document.addEventListener('input',e=>{if(e.target.matches('.search-answers')){const text=e.target.value.toLowerCase();e.target.nextElementSibling.querySelectorAll('li').forEach(li=>li.hidden=!li.dataset.answer.includes(text));}});
document.addEventListener('submit',e=>{if(e.target.id==='suggestion-form'){e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;api('feedback',{kind:'suggestion',text:$('suggestion').value}).then(()=>{$('suggestion-status').textContent='Thanks — noted.';$('suggestion').value=''}).catch(err=>$('suggestion-status').textContent=err.message).finally(()=>button.disabled=false)}
if(e.target.id==='claim-form'){e.preventDefault();void claimUsertag($('claim-usertag').value.trim());}
if(e.target.id==='recover-form'){e.preventDefault();void recoverAccount($('recover-usertag').value.trim(),$('recover-code').value.trim());}
if(e.target.id==='friend-form'){e.preventDefault();const tag=$('friend-usertag').value.trim();if(!tag)return;const status=$('friend-status');status.hidden=true;api('friends/add',{usertag:tag}).then(()=>{$('friend-usertag').value='';renderFriends();}).catch(err=>{status.textContent=err.message;status.hidden=false;});}
if(e.target.id==='h2h-join-form'){e.preventDefault();const code=$('h2h-join-code').value.trim().toUpperCase();const status=$('h2h-lobby-status');status.hidden=true;api('match/join',{code}).then(()=>renderH2hWaiting(code)).catch(err=>{status.textContent=err.message;status.hidden=false;});}
});
document.querySelectorAll('dialog').forEach(d=>{d.addEventListener('close',()=>{void resumeGame();if(d.id==='h2h-dialog'){stopH2hClock();h2h=null;}});d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}})});
$('export-history').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(read('ok:history',{}),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='puckit-history.json';a.click();URL.revokeObjectURL(url)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('guide').open)closeGuide();if(e.key.toLowerCase()==='f'&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)&&!e.ctrlKey&&!e.metaKey){if(document.fullscreenElement)document.exitFullscreen?.();else $('game').requestFullscreen?.().catch(()=>{})}});
function viewport(){const height=window.visualViewport?.height||innerHeight;document.documentElement.style.setProperty('--vh',height+'px')}viewport();window.visualViewport?.addEventListener('resize',viewport);window.addEventListener('resize',viewport);
window.render_game_to_text=()=>JSON.stringify({phase,prompt:game?.prompts[game.round]?.text||null,round:game?.round??0,totalRounds:7,score:Math.round(visualScore),targetScore:currentScore,depth:Math.round(scene.depth),targetDepth:scene.target,cameraDepth:Math.round(scene.cameraDepth),effect:scene.fx?.tier||null,seconds:game?Math.max(0,Math.ceil((game.roundStart+ROUND_MS-now())/1000)):null,results:game?.results.map(r=>({answer:r.answer,tier:r.tier,score:r.score}))||[],draft:$('answer').value,correction,mode:game?.mode||'daily',paused,sound:{supported:!!(window.AudioContext||window.webkitAudioContext),state:sound.ac?.state||'not-started',muted:sound.muted},coordinates:'origin at top-left, x rightward, y downward; distance in feet',lowPower:settings.lowPower});
window.advanceTime=async ms=>{if(!runtime.local)return;clockOffset+=Math.max(0,ms);scene.time+=ms/1000;scene.depth=scene.target;scene.active=scene.targetActive;scene.cameraDepth=scene.cameraTarget;scene.cameraJob=null;scene.draw();tick();await new Promise(r=>setTimeout(r,0));};
setInterval(tick,80);
(async()=>{try{today=await api('today');$('day-number').textContent='GAME #'+today.dayNumber;$('sample-note').hidden=!today.sample;const saved=read('ok:run',null);if(saved?.date===today.date&&saved?.runId){try{setGame(await api('state?run='+encodeURIComponent(saved.runId)));if(game.pausedAt)setGame(await api('pause',{runId:game.runId,paused:false}));if(game.completed)await showResults();else if(game.roundStart===null)showLanding(game.results.at(-1));else showRound()}catch{write('ok:run',null)}}}catch(e){$('boot-error').textContent=e.message;$('boot-error').hidden=false;}})();
