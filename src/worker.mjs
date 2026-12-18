import { SITE } from './config.mjs';
import { documents } from './docs.mjs';
import { homePage, infoPage } from './html.mjs';
import { sampleForDay, POOL } from './demo.mjs';
import { aiPrompt, aiGrade } from './ai.mjs';
import { TIERS, normalize, matchAnswer, etDate, resetAt, ROUND_MS, PREVIEW_MS } from '../public/rules.mjs';

const cache = new Map();
const json = (data, status = 200, extra = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...extra } });
const fail = (message, status = 400) => json({ error: message }, status);
const playerId = request => request.headers.get('Cookie')?.match(/(?:^|;\s*)ok_player=([a-f0-9-]{36})/)?.[1];
const userId = request => request.headers.get('Cookie')?.match(/(?:^|;\s*)ok_user=([a-f0-9-]{36})/)?.[1];
async function sha256hex(text) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(x => x.toString(16).padStart(2, '0')).join('');
}
function cookie(name, value, secure) {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure ? '; Secure' : ''}`;
}
function withCookies(data, status, cookies) {
  const h = new Headers({ 'Cache-Control': 'no-store', 'Content-Type': 'application/json' });
  for (const c of cookies) h.append('Set-Cookie', c);
  return new Response(JSON.stringify(data), { status, headers: h });
}
function randomCode(len, alphabet) {
  return [...crypto.getRandomValues(new Uint8Array(len))].map(b => alphabet[b % alphabet.length]).join('');
}
const usertagValid = tag => /^[A-Za-z0-9_]{3,20}$/.test(tag || '');
// Mirrors the client's own sportStats() aggregation (public/app.mjs) but reads from D1
// so a friend's stats can be viewed from any device, not just the one that played them.
async function statsForPlayer(env, player) {
  const runs = (await env.DB.prepare('SELECT id,date,mode,puzzle_json FROM runs WHERE player=? AND completed=1').bind(player).all()).results;
  const bySport = {};
  for (const run of runs) {
    const answers = (await env.DB.prepare('SELECT round,score FROM answers WHERE run_id=?').bind(run.id).all()).results;
    const puzzle = run.mode === 'practice' && run.puzzle_json ? JSON.parse(run.puzzle_json) : await puzzleFor(env, run.date);
    for (const a of answers) {
      const sport = puzzle.prompts[a.round]?.sport || 'other';
      bySport[sport] = bySport[sport] || { points: 0, rounds: 0 };
      bySport[sport].points += a.score; bySport[sport].rounds += 1;
    }
  }
  const sports = Object.entries(bySport).map(([sport, s]) => ({ sport, average: Math.round(s.points / s.rounds * 10) / 10, rounds: s.rounds })).sort((a, b) => b.average - a.average);
  return { sports, games: runs.length };
}
function headers(response, additional = {}) {
  const h = new Headers(response.headers);
  for (const [k, v] of Object.entries({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'X-Frame-Options': 'SAMEORIGIN', ...additional })) h.set(k, v);
  return new Response(response.body, { status: response.status, headers: h });
}
export function dayNumberFor(date) {
  return Math.floor((Date.parse(date) - Date.parse('2026-07-16')) / 86400000) + 1;
}
async function puzzleFor(env, date) {
  if (cache.has(date)) return cache.get(date);
  const row = await env.DB.prepare('SELECT content FROM puzzles WHERE date=?').bind(date).first();
  if (row) { const p = JSON.parse(row.content); cache.set(date, p); return p; }
  const puzzle = { ...sampleForDay(dayNumberFor(date)), date, sample: true };
  cache.set(date, puzzle);
  return puzzle;
}
async function saveSample(env, puzzle) {
  if (puzzle.sample) await env.DB.prepare('INSERT OR IGNORE INTO puzzles(date,day_number,source,content) VALUES(?,?,?,?)').bind(puzzle.date, puzzle.dayNumber, puzzle.source, JSON.stringify(puzzle)).run();
}
// Unlimited mode: a fresh 7-round puzzle generated per run, not shared across players.
// Each round tries Workers AI first and falls back to the static pool if AI is
// unavailable or a generation fails, so the mode still works without the AI binding.
async function buildAiPuzzle(env, date, dayNumber) {
  const prompts = [];
  for (let i = 0; i < 7; i++) {
    const generated = await aiPrompt(env).catch(() => null);
    if (generated) prompts.push({ id: 'p' + (i + 1), text: generated.text, sport: generated.sport, ai: true });
    else { const pick = POOL[Math.floor(Math.random() * POOL.length)]; prompts.push({ id: 'p' + (i + 1), text: pick.text, sport: pick.sport, answers: pick.answers }); }
  }
  return { date, dayNumber, source: prompts.some(p => p.ai) ? 'Live AI-generated (Cloudflare Workers AI)' : 'Puckit sample bank', ai: true, prompts };
}
async function puzzleForRun(env, run) {
  if (run.mode === 'practice' && run.puzzle_json) return JSON.parse(run.puzzle_json);
  return puzzleFor(env, run.date);
}
function promptDTO(puzzle) {
  return { date: puzzle.date, dayNumber: puzzle.dayNumber, sample: !!puzzle.sample, source: puzzle.source, resetsAt: resetAt(puzzle.date), prompts: puzzle.prompts.map(({ id, text, sport }) => ({ id, text, sport })) };
}
async function state(env, run) {
  const results = (await env.DB.prepare('SELECT round,raw_answer AS rawAnswer,answer,tier,score FROM answers WHERE run_id=? ORDER BY round').bind(run.id).all()).results;
  const puzzle = await puzzleForRun(env, run);
  return { ...promptDTO(puzzle), runId: run.id, mode: run.mode, round: run.next_round, roundStart: run.round_start, pausedAt: run.paused_at || null, serverNow: Date.now(), completed: !!run.completed, results, score: results.reduce((s, r) => s + r.score, 0) };
}
async function ownRun(env, id, player) {
  if (!/^[a-f0-9-]{36}$/.test(id || '')) return null;
  return env.DB.prepare('SELECT * FROM runs WHERE id=? AND player=?').bind(id, player || '').first();
}
async function limit(env, request, player) {
  const window = Math.floor(Date.now() / 60000);
  const key = await sha256hex(`${player || ''}|${request.headers.get('CF-Connecting-IP') || 'local'}|${window}`);
  const count = await env.DB.prepare('INSERT INTO rate_limits(key,window,count) VALUES(?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1 RETURNING count').bind(key, window).first();
  if (count.count === 1) await env.DB.prepare('DELETE FROM rate_limits WHERE window<?').bind(window - 5).run();
  return count.count <= 100;
}
async function api(request, env, url) {
  const date = etDate(), path = url.pathname, player = playerId(request);
  if (request.method === 'GET' && path === '/api/today') return json(promptDTO(await puzzleFor(env, date)));
  if (request.method === 'GET' && path === '/api/health') return json({ ok: true, name: SITE.name, database: !!(await env.DB.prepare('SELECT 1 AS ok').first()), storage: !!env.BUCKET });
  if (request.method === 'GET' && path === '/api/state') {
    const run = await ownRun(env, url.searchParams.get('run'), player);
    return run ? json(await state(env, run)) : fail('Game not found on this browser.', 404);
  }
  if (request.method === 'GET' && path === '/api/review') {
    const run = await ownRun(env, url.searchParams.get('run'), player);
    if (!run?.completed) return fail('Finish your game before opening the answer sheet.', 403);
    const puzzle = await puzzleForRun(env, run);
    if (puzzle.ai) return json({ ai: true, prompts: puzzle.prompts.map(p => ({ id: p.id, text: p.text })), population: 0, betterThan: null, dist: Array.from({ length: 71 }, () => 0) });
    const population = (await env.DB.prepare("SELECT r.id,SUM(a.score) AS score FROM runs r JOIN answers a ON a.run_id=r.id WHERE r.date=? AND r.mode='daily' AND r.completed=1 GROUP BY r.id").bind(run.date).all()).results;
    const own = await state(env, run);
    const others = population.filter(p => p.id !== run.id);
    const dist = Array.from({ length: 71 }, () => 0);
    others.forEach(p => dist[Math.min(70, Math.floor(p.score / 10))]++);
    return json({ prompts: puzzle.prompts.map(p => ({ ...p, answers: p.answers.map(a => ({ ...a, score: TIERS[a.tier].score })).sort((a,b) => b.score - a.score || a.answer.localeCompare(b.answer)) })), population: others.length, betterThan: others.length >= 5 ? Math.round(others.filter(p => p.score < own.score).length / others.length * 100) : null, dist });
  }
  if (request.method === 'GET' && path === '/api/account/me') {
    const uid = userId(request);
    const user = uid && await env.DB.prepare('SELECT usertag,player FROM users WHERE id=?').bind(uid).first();
    if (!user) return json({ user: null });
    return json({ user: { usertag: user.usertag, stats: await statsForPlayer(env, user.player) } });
  }
  if (request.method === 'GET' && path === '/api/friends/list') {
    const uid = userId(request);
    if (!uid) return fail('Claim a usertag first.', 403);
    // Collapse each pair to one row from "my" point of view (the other person's usertag + combined status).
    const mine = (await env.DB.prepare('SELECT friend_id AS otherId,status FROM friends WHERE user_id=?').bind(uid).all()).results;
    const theirs = (await env.DB.prepare('SELECT user_id AS otherId,status FROM friends WHERE friend_id=?').bind(uid).all()).results;
    const ids = [...new Set([...mine.map(r=>r.otherId), ...theirs.map(r=>r.otherId)])];
    const friends = [];
    for (const otherId of ids) {
      const outgoing = mine.find(r => r.otherId === otherId);
      const incoming = theirs.find(r => r.otherId === otherId);
      const status = outgoing?.status === 'accepted' || incoming?.status === 'accepted' ? 'accepted' : (outgoing ? 'requested' : 'incoming');
      const other = await env.DB.prepare('SELECT usertag FROM users WHERE id=?').bind(otherId).first();
      if (other) friends.push({ usertag: other.usertag, status });
    }
    return json({ friends });
  }
  if (request.method === 'GET' && path === '/api/friends/stats') {
    const uid = userId(request);
    if (!uid) return fail('Claim a usertag first.', 403);
    const tag = (url.searchParams.get('usertag') || '').toLowerCase();
    const target = await env.DB.prepare('SELECT id,usertag,player FROM users WHERE usertag_lower=?').bind(tag).first();
    if (!target) return fail('No one has that usertag.', 404);
    const friendly = await env.DB.prepare("SELECT 1 FROM friends WHERE status='accepted' AND ((user_id=? AND friend_id=?) OR (user_id=? AND friend_id=?))").bind(uid,target.id,target.id,uid).first();
    if (!friendly) return fail('You are not friends with that usertag yet.', 403);
    return json({ usertag: target.usertag, stats: await statsForPlayer(env, target.player) });
  }
  if (request.method === 'GET' && path === '/api/match/prompt') {
    // Read-only: lets the client show the current round before answering it.
    // /api/match/answer only ever echoes back the round it just scored.
    const uid = userId(request), code = (url.searchParams.get('code') || '').toUpperCase();
    if (!uid) return fail('Claim a usertag first.', 403);
    const match = await env.DB.prepare('SELECT * FROM matches WHERE code=?').bind(code).first();
    const mp = match && await env.DB.prepare('SELECT * FROM match_players WHERE code=? AND user_id=?').bind(code, uid).first();
    if (!mp) return fail('You have not joined this match.', 404);
    if (mp.completed_at) return json({ completed: true, score: mp.score });
    if (!mp.started_at) return fail('Start the match first.', 409);
    const elapsed = Date.now() - mp.started_at;
    if (elapsed >= 180000) { await env.DB.prepare('UPDATE match_players SET completed_at=? WHERE code=? AND user_id=? AND completed_at IS NULL').bind(mp.started_at + 180000, code, uid).run(); return json({ completed: true, score: mp.score }); }
    const puzzle = await puzzleFor(env, match.date);
    const order = JSON.parse(mp.order_json), prompt = puzzle.prompts[order[mp.next_round]];
    return json({ round: mp.next_round, promptText: prompt.text, sport: prompt.sport, timeLeftMs: Math.max(0, 180000 - elapsed) });
  }
  if (request.method === 'GET' && path === '/api/match/state') {
    const uid = userId(request), code = (url.searchParams.get('code') || '').toUpperCase();
    if (!uid) return fail('Claim a usertag first.', 403);
    const match = await env.DB.prepare('SELECT * FROM matches WHERE code=?').bind(code).first();
    if (!match) return fail('No match with that code.', 404);
    const players = (await env.DB.prepare('SELECT mp.*,u.usertag FROM match_players mp JOIN users u ON u.id=mp.user_id WHERE mp.code=?').bind(code).all()).results;
    const me = players.find(p => p.user_id === uid);
    if (!me) return fail('You have not joined this match.', 403);
    const now = Date.now();
    // A player who ran out the clock without submitting a last answer is finalized
    // here, lazily, so the opponent sees "completed" without waiting on them.
    const timedOut = players.filter(p => p.started_at && !p.completed_at && now - p.started_at >= 180000);
    for (const p of timedOut) await env.DB.prepare('UPDATE match_players SET completed_at=? WHERE code=? AND user_id=? AND completed_at IS NULL').bind(p.started_at + 180000, code, p.user_id).run();
    for (const p of timedOut) p.completed_at = p.started_at + 180000;
    return json({ code, date: match.date, players: players.map(p => ({ usertag: p.usertag, you: p.user_id === uid, round: p.next_round, score: p.score, started: !!p.started_at, completed: !!p.completed_at, timeLeftMs: p.started_at && !p.completed_at ? Math.max(0, 180000 - (now - p.started_at)) : null })) });
  }
  if (request.method !== 'POST') return fail('Unknown endpoint.', 404);
  if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin) return fail('Cross-origin requests are not accepted.', 403);
  if (Number(request.headers.get('Content-Length') || 0) > 8000) return fail('Request is too large.', 413);
  if (!await limit(env, request, player)) return fail('Too many requests. Take a breath and try again.', 429);
  let data; try { const raw = await request.text(); if (raw.length > 8000) return fail('Request is too large.', 413); data = JSON.parse(raw); } catch { return fail('Invalid request.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('Invalid request.');
  if (path === '/api/start') {
    const id = player || crypto.randomUUID(), mode = data.practice === true ? 'practice' : 'daily';
    let run = mode === 'daily' ? await env.DB.prepare("SELECT * FROM runs WHERE player=? AND date=? AND mode='daily'").bind(id, date).first() : null;
    if (mode === 'daily') { const puzzle = await puzzleFor(env, date); await saveSample(env, puzzle); }
    if (!run) {
      const rid = crypto.randomUUID();
      const puzzleJson = mode === 'practice' ? JSON.stringify(await buildAiPuzzle(env, date, dayNumberFor(date))) : null;
      await env.DB.prepare('INSERT OR IGNORE INTO runs(id,player,date,mode,round_start,created_at,puzzle_json) VALUES(?,?,?,?,?,?,?)').bind(rid, id, date, mode, Date.now() + PREVIEW_MS, Date.now(), puzzleJson).run();
      run = mode === 'daily' ? await env.DB.prepare("SELECT * FROM runs WHERE player=? AND date=? AND mode='daily'").bind(id,date).first() : await ownRun(env,rid,id);
    }
    return json(await state(env, run), 200, { 'Set-Cookie': `ok_player=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${url.protocol === 'https:' ? '; Secure' : ''}` });
  }
  const secure = url.protocol === 'https:';
  if (path === '/api/account/claim') {
    if (userId(request)) return fail('This browser already has a usertag.', 409);
    const tag = String(data.usertag || '').trim();
    if (!usertagValid(tag)) return fail('Usertags are 3-20 letters, numbers or underscores.');
    const taken = await env.DB.prepare('SELECT 1 FROM users WHERE usertag_lower=?').bind(tag.toLowerCase()).first();
    if (taken) return fail('That usertag is already taken.', 409);
    const pid = player || crypto.randomUUID();
    const uid = crypto.randomUUID();
    const recoveryCode = randomCode(5, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789') + '-' + randomCode(5, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    await env.DB.prepare('INSERT INTO users(id,usertag,usertag_lower,player,recovery_hash,created_at) VALUES(?,?,?,?,?,?)').bind(uid, tag, tag.toLowerCase(), pid, await sha256hex(recoveryCode), Date.now()).run();
    return withCookies({ usertag: tag, recoveryCode }, 200, [cookie('ok_user', uid, secure), cookie('ok_player', pid, secure)]);
  }
  if (path === '/api/account/recover') {
    const tag = String(data.usertag || '').trim().toLowerCase(), code = String(data.recoveryCode || '').trim().toUpperCase();
    const user = tag && await env.DB.prepare('SELECT * FROM users WHERE usertag_lower=?').bind(tag).first();
    if (!user || user.recovery_hash !== await sha256hex(code)) return fail('That usertag and recovery code do not match.', 403);
    // Resync this device's player cookie to the account's original player id so
    // existing and future game history merges under one identity.
    return withCookies({ usertag: user.usertag }, 200, [cookie('ok_user', user.id, secure), cookie('ok_player', user.player, secure)]);
  }
  if (path === '/api/friends/add') {
    const uid = userId(request);
    if (!uid) return fail('Claim a usertag first.', 403);
    const tag = String(data.usertag || '').trim().toLowerCase();
    const target = await env.DB.prepare('SELECT id,usertag FROM users WHERE usertag_lower=?').bind(tag).first();
    if (!target) return fail('No one has that usertag.', 404);
    if (target.id === uid) return fail('You cannot friend yourself.');
    const incoming = await env.DB.prepare("SELECT 1 FROM friends WHERE user_id=? AND friend_id=? AND status='pending'").bind(target.id, uid).first();
    if (incoming) { await env.DB.prepare("UPDATE friends SET status='accepted' WHERE user_id=? AND friend_id=?").bind(target.id, uid).run(); return json({ ok: true, status: 'accepted' }); }
    const existing = await env.DB.prepare('SELECT status FROM friends WHERE user_id=? AND friend_id=?').bind(uid, target.id).first();
    if (existing) return fail(existing.status === 'accepted' ? 'You are already friends.' : 'Request already sent.', 409);
    await env.DB.prepare('INSERT INTO friends(user_id,friend_id,status,created_at) VALUES(?,?,?,?)').bind(uid, target.id, 'pending', Date.now()).run();
    return json({ ok: true, status: 'requested' });
  }
  if (path === '/api/friends/accept') {
    const uid = userId(request);
    if (!uid) return fail('Claim a usertag first.', 403);
    const tag = String(data.usertag || '').trim().toLowerCase();
    const target = await env.DB.prepare('SELECT id FROM users WHERE usertag_lower=?').bind(tag).first();
    const row = target && await env.DB.prepare("SELECT 1 FROM friends WHERE user_id=? AND friend_id=? AND status='pending'").bind(target.id, uid).first();
    if (!row) return fail('No pending request from that usertag.', 404);
    await env.DB.prepare("UPDATE friends SET status='accepted' WHERE user_id=? AND friend_id=?").bind(target.id, uid).run();
    return json({ ok: true });
  }
  if (path === '/api/match/create') {
    const uid = userId(request);
    if (!uid) return fail('Claim a usertag first.', 403);
    let code; for (let i = 0; i < 6; i++) { const candidate = randomCode(4, 'ABCDEFGHJKLMNPQRSTUVWXYZ'); if (!await env.DB.prepare('SELECT 1 FROM matches WHERE code=?').bind(candidate).first()) { code = candidate; break; } }
    if (!code) return fail('Could not generate a match code — try again.', 503);
    const puzzle = await puzzleFor(env, date); await saveSample(env, puzzle);
    const order = JSON.stringify([...puzzle.prompts.keys()].sort(() => Math.random() - 0.5));
    await env.DB.batch([
      env.DB.prepare('INSERT INTO matches(code,date,creator_id,created_at) VALUES(?,?,?,?)').bind(code, date, uid, Date.now()),
      env.DB.prepare('INSERT INTO match_players(code,user_id,order_json,next_round,score) VALUES(?,?,?,0,0)').bind(code, uid, order),
    ]);
    return json({ code });
  }
  if (path === '/api/match/join') {
    const uid = userId(request), code = String(data.code || '').trim().toUpperCase();
    if (!uid) return fail('Claim a usertag first.', 403);
    const match = await env.DB.prepare('SELECT * FROM matches WHERE code=?').bind(code).first();
    if (!match) return fail('No match with that code.', 404);
    const already = await env.DB.prepare('SELECT 1 FROM match_players WHERE code=? AND user_id=?').bind(code, uid).first();
    if (already) return json({ code, ok: true });
    const count = (await env.DB.prepare('SELECT COUNT(*) AS n FROM match_players WHERE code=?').bind(code).first()).n;
    if (count >= 2) return fail('This match is already full.', 409);
    const puzzle = await puzzleFor(env, match.date);
    const order = JSON.stringify([...puzzle.prompts.keys()].sort(() => Math.random() - 0.5));
    await env.DB.prepare('INSERT INTO match_players(code,user_id,order_json,next_round,score) VALUES(?,?,?,0,0)').bind(code, uid, order).run();
    return json({ code, ok: true });
  }
  if (path === '/api/match/start') {
    const uid = userId(request), code = String(data.code || '').trim().toUpperCase();
    if (!uid) return fail('Claim a usertag first.', 403);
    await env.DB.prepare('UPDATE match_players SET started_at=? WHERE code=? AND user_id=? AND started_at IS NULL').bind(Date.now(), code, uid).run();
    return json({ ok: true });
  }
  if (path === '/api/match/answer') {
    const uid = userId(request), code = String(data.code || '').trim().toUpperCase();
    if (!uid) return fail('Claim a usertag first.', 403);
    const match = await env.DB.prepare('SELECT * FROM matches WHERE code=?').bind(code).first();
    const mp = match && await env.DB.prepare('SELECT * FROM match_players WHERE code=? AND user_id=?').bind(code, uid).first();
    if (!mp) return fail('You have not joined this match.', 404);
    if (!mp.started_at) return fail('Start the match first.', 409);
    if (mp.completed_at) return fail('You already finished this match.', 409);
    const elapsed = Date.now() - mp.started_at;
    if (elapsed >= 180000) { await env.DB.prepare('UPDATE match_players SET completed_at=? WHERE code=? AND user_id=? AND completed_at IS NULL').bind(mp.started_at + 180000, code, uid).run(); return json({ timeUp: true, score: mp.score }); }
    const puzzle = await puzzleFor(env, match.date);
    const order = JSON.parse(mp.order_json), prompt = puzzle.prompts[order[mp.next_round]];
    const raw = typeof data.answer === 'string' ? data.answer.trim().slice(0, 256) : '';
    const result = raw ? matchAnswer(raw, prompt.answers) : null;
    const score = result ? TIERS[result.tier].score : 0;
    const nextRound = mp.next_round + 1, completedNow = nextRound >= 7;
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO match_answers(code,user_id,round,raw_answer,answer,tier,score,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(code, uid, mp.next_round, raw || null, result?.answer || null, result?.tier || null, score, Date.now()),
      env.DB.prepare('UPDATE match_players SET next_round=?,score=score+?,completed_at=? WHERE code=? AND user_id=? AND next_round=?').bind(nextRound, score, completedNow ? Date.now() : null, code, uid, mp.next_round),
    ]);
    return json({ round: mp.next_round, promptText: prompt.text, answer: result?.answer || null, tier: result?.tier || null, score, nextRound, completed: completedNow, timeLeftMs: Math.max(0, 180000 - (Date.now() - mp.started_at)) });
  }
  if (path === '/api/pause') {
    const run = await ownRun(env,data.runId,player);
    if (!run) return fail('Game not found.',404);
    if (data.paused === true && !run.completed && run.round_start !== null && !run.paused_at && Date.now() <= run.round_start + ROUND_MS) {
      await env.DB.prepare('UPDATE runs SET paused_at=? WHERE id=? AND paused_at IS NULL').bind(Date.now(),run.id).run();
    } else if (data.paused === false && run.paused_at) {
      await env.DB.prepare('UPDATE runs SET round_start=round_start+?-paused_at,paused_at=NULL WHERE id=? AND paused_at IS NOT NULL').bind(Date.now(),run.id).run();
    }
    return json(await state(env,await ownRun(env,run.id,player)));
  }
  if (path === '/api/next') {
    const run = await ownRun(env, data.runId, player);
    if (!run) return fail('Game not found.',404);
    if (run.paused_at) return fail('Close the menu to resume your game.',409);
    if (!run.completed && run.round_start === null) await env.DB.prepare('UPDATE runs SET round_start=? WHERE id=? AND round_start IS NULL AND completed=0').bind(Date.now()+PREVIEW_MS,run.id).run();
    return json(await state(env, await ownRun(env,run.id,player)));
  }
  if (path === '/api/answer') {
    const run = await ownRun(env,data.runId,player);
    if (!run) return fail('Game not found.',404);
    if (run.paused_at) return fail('Close the menu to resume your game.',409);
    if (run.completed || run.round_start === null || data.round !== run.next_round) return json({ state: await state(env, run), alreadyScored: true });
    if (Date.now() < run.round_start && env.LOCAL_DEVELOPMENT !== 'true') return fail('The answer window has not opened yet.',409);
    const puzzle = await puzzleForRun(env,run), prompt = puzzle.prompts[run.next_round];
    const raw = typeof data.answer === 'string' ? data.answer.trim().slice(0,256) : '';
    const late = Date.now() > run.round_start + ROUND_MS;
    // A small network grace period applies only to the client's timed submission.
    // A late manual request cannot revive an expired answer window.
    const timely = !late || (data.timeout === true && Date.now() <= run.round_start + ROUND_MS + 1500);
    let match = null;
    if (raw && timely) {
      if (prompt.ai) { const graded = await aiGrade(env, prompt.text, raw).catch(() => null); match = graded ? { answer: graded.answer, tier: graded.tier, correction: false, quip: graded.correction ? `corrected: “${raw}” → “${graded.answer}”` : null } : null; }
      else match = matchAnswer(raw,prompt.answers);
    }
    if (!match && raw && !late && !data.timeout) return json({ rejected: true, message: `“${raw}”: no echo. try again` });
    if (match?.correction && data.confirm !== true && !late && !data.timeout && data.previewCorrection !== false) return json({ correction: match.answer, original: raw });
    const result = { round: run.next_round, rawAnswer: raw || null, answer: match?.answer || null, tier: match?.tier || null, score: match ? TIERS[match.tier].score : 0, quip: match?.quip || null, promptText: prompt.text };
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO answers(run_id,round,raw_answer,answer,tier,score,created_at) SELECT id,?,?,?,?,?,? FROM runs WHERE id=? AND next_round=? AND round_start IS NOT NULL AND completed=0').bind(result.round,result.rawAnswer,result.answer,result.tier,result.score,now,run.id,result.round),
      env.DB.prepare('UPDATE runs SET next_round=?,round_start=NULL,completed=? WHERE id=? AND next_round=? AND EXISTS(SELECT 1 FROM answers WHERE run_id=? AND round=?)').bind(result.round+1,result.round===6?1:0,run.id,result.round,run.id,result.round),
    ]);
    const fresh = await state(env, await ownRun(env,run.id,player));
    const accepted = fresh.results.find(r => r.round === result.round);
    return json({ result: { ...result, ...accepted }, state: fresh });
  }
  if (path === '/api/feedback') {
    if (!player) return fail('Play a game first.',403);
    const text = String(data.text || '').trim().slice(0,1000), kind = data.kind === 'suggestion' ? 'suggestion' : 'rating';
    if (!text) return fail('Please enter a message.');
    const existing = await env.DB.prepare('SELECT COUNT(*) AS n FROM feedback WHERE player=? AND date=?').bind(player,date).first();
    if (existing.n >= 3) return fail('Thanks — enough feedback for today.',429);
    await env.DB.prepare('INSERT INTO feedback(player,date,kind,text,created_at) VALUES(?,?,?,?,?)').bind(player,date,kind,text,Date.now()).run();
    return json({ ok:true });
  }
  return fail('Unknown endpoint.',404);
}
export default {
  async fetch(request,env,ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) return headers(await api(request,env,url));
      if (!['GET','HEAD'].includes(request.method)) return headers(fail('Method not allowed.',405));
      const docs = documents();
      if (docs[url.pathname]) return headers(new Response(request.method==='HEAD'?null:docs[url.pathname],{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-cache'}}));
      if (url.pathname === '/') return headers(new Response(request.method==='HEAD'?null:homePage(url.searchParams.get('lang') === 'zh' ? 'zh':'en',env),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}}));
      if (['/privacy','/about'].includes(url.pathname)) return headers(new Response(request.method==='HEAD'?null:infoPage(url.pathname),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=300'}}));
      if (url.pathname === '/robots.txt') return headers(new Response(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${SITE.origin}/sitemap.xml\n`,{headers:{'Content-Type':'text/plain; charset=utf-8'}}));
      if (url.pathname === '/sitemap.xml') return headers(new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/about','/privacy'].map(p=>`<url><loc>${SITE.origin}${p}</loc></url>`).join('')+'</urlset>',{headers:{'Content-Type':'application/xml; charset=utf-8'}}));
      if (url.pathname === '/BingSiteAuth.xml' && env.BING_VERIFY) return headers(new Response(`<?xml version="1.0"?><users><user>${env.BING_VERIFY.replace(/[^a-zA-Z0-9]/g,'')}</user></users>`,{headers:{'Content-Type':'application/xml'}}));
      // R2 is private: expose only deliberately public, versioned assets.
      if (url.pathname.startsWith('/media/')) {
        const key=url.pathname.slice(7);
        if (!/^assets\/[a-zA-Z0-9/_.-]+$/.test(key)||key.includes('..')) return fail('Not found.',404);
        const object=await env.BUCKET?.get(key);
        if(!object)return fail('Not found.',404);
        const h=new Headers({'Cache-Control':'public, max-age=86400'});object.writeHttpMetadata(h);h.set('ETag',object.httpEtag);
        return headers(new Response(request.method==='HEAD'?null:object.body,{headers:h}));
      }
      const asset = await env.ASSETS.fetch(request);
      return headers(asset, asset.ok ? { 'Cache-Control': url.pathname.endsWith('.woff2') ? 'public, max-age=31536000, immutable' : 'public, max-age=300' } : {});
    } catch (e) { console.error('Request failed:',e.message); return headers(fail('The signal is temporarily lost. Please retry.',503)); }
  },
};
