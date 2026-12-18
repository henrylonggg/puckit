// Live AI-generated content for Unlimited mode only. Daily and Head-to-Head keep the
// static, hand-verified pool in demo.mjs, because a shared/competitive puzzle needs an
// answer key that is fixed and fair for every player. Unlimited mode is solo and casual,
// so it can afford a model generating a fresh prompt and grading each guess live instead.
const MODEL = '@cf/meta/llama-3.1-8b-instruct';
const TIER_WORDS = ['plankton', 'tooclever', 'schooler', 'rare', 'deepcut', 'krillion'];

function firstJSON(text) {
  const m = String(text || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

export async function aiPrompt(env) {
  if (!env.AI) return null;
  const sports = ['American football', 'basketball', 'baseball', 'ice hockey', 'soccer', 'tennis', 'golf', 'the Olympics', 'boxing', 'motorsport', 'cricket', 'combat sports'];
  const sport = sports[Math.floor(Math.random() * sports.length)];
  const res = await env.AI.run(MODEL, {
    messages: [
      { role: 'system', content: 'You write short "name any ___" sports trivia prompts for a game. Each prompt must have a wide-open answer space (dozens to hundreds of valid, verifiable answers), not a single fixed answer. Reply with only the prompt text, one sentence, no quotes, no preamble.' },
      { role: 'user', content: `Write one such prompt about ${sport}. Example style: "Name any player who has hit 500 home runs in MLB history" or "Name any country that has competed in the FIFA World Cup".` },
    ],
    max_tokens: 80,
  }).catch(() => null);
  const text = res?.response?.trim().replace(/^"|"$/g, '').replace(/\.$/, '');
  return text ? { text, sport: sport.toLowerCase().replace(/^the /, '') } : null;
}

export async function aiGrade(env, promptText, guess) {
  if (!env.AI || !guess) return null;
  const res = await env.AI.run(MODEL, {
    messages: [
      { role: 'system', content: 'You grade one free-text answer to a sports trivia prompt. Reply with ONLY a single JSON object, no other text, matching exactly this shape: {"valid": boolean, "answer": string, "obscurity": "common"|"uncommon"|"notable"|"obscure"|"very_obscure"|"legendary_obscurity", "correction": string|null}. "valid" is whether the guess names something true and verifiable for the prompt (be strict - if you are not confident it is factually correct, say false). "answer" is the canonical, corrected form of the guess (fix typos/shorthand) when valid, else echo the guess. "obscurity" ranks how well-known this particular correct answer is among people who would attempt this prompt: common = the first thing almost everyone says, uncommon = a popular "clever" pick, notable = a solid but unremarkable correct answer, obscure = a real answer most people would not think of, very_obscure = a genuine deep cut, legendary_obscurity = reserve this for the single most surprising, delightful correct answer you can think of for this exact prompt. "correction" is a short note only if you corrected a typo/misspelling, else null.' },
      { role: 'user', content: `Prompt: ${promptText}\nAnswer given: ${guess}` },
    ],
    max_tokens: 150,
  }).catch(() => null);
  const parsed = firstJSON(res?.response);
  if (!parsed || typeof parsed.valid !== 'boolean') return null;
  const tierByObscurity = { common: 'plankton', uncommon: 'tooclever', notable: 'schooler', obscure: 'rare', very_obscure: 'deepcut', legendary_obscurity: 'krillion' };
  const tier = tierByObscurity[parsed.obscurity] || 'schooler';
  return parsed.valid ? { answer: String(parsed.answer || guess).slice(0, 120), tier, correction: parsed.correction || null } : null;
}
export const TIER_IDS = TIER_WORDS;
