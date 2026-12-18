export const TIERS = {
  plankton: { name: 'Pee Wee', score: 10, emoji: '🏒', color: '#8fa3c4', blurb: 'The first thing every rink rat blurts out.' },
  tooclever: { name: 'Beer League Hero', score: 15, emoji: '🤡', color: '#ff9f43', blurb: 'The "obscure" pick every weekend warrior tries.' },
  schooler: { name: 'Varsity', score: 30, emoji: '⛸️', color: '#4de3ff', blurb: 'Solid — makes the roster.' },
  rare: { name: 'All-Star', score: 60, emoji: '🥅', color: '#ff3b3b', blurb: 'An uncommon answer. Nice snipe.' },
  deepcut: { name: 'Hall of Fame', score: 85, emoji: '🪖', color: '#9d7bff', blurb: 'True obscurity. Few go this deep.' },
  krillion: { name: 'Original Six', score: 100, emoji: '🏆', color: '#ffd166', blurb: 'The designated gem. Top shelf, no biscuit.' },
};
export const BANDS = [
  { min: 0, max: 150, tier: 'plankton', name: 'Pee Wee', text: 'Plenty of ice left to cover.' },
  { min: 151, max: 250, tier: 'schooler', name: 'Varsity', text: 'Skating with the roster.' },
  { min: 251, max: 350, tier: 'rare', name: 'All-Star', text: 'Top of the lineup. Nice.' },
  { min: 351, max: 449, tier: 'deepcut', name: 'Hall of Fame', text: 'Seriously deep cut. Hockey-nerd status.' },
  { min: 450, max: 700, tier: 'krillion', name: 'Original Six', text: 'Rafters material. Absurd.' },
];
export const ROUND_MS = 25000;
export const PREVIEW_MS = 3000;
export const ROUNDS = 7;
export const bandFor = score => [...BANDS].reverse().find(b => score >= b.min) || BANDS[0];
export const normalize = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
export function etDate(now = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
}
export function resetAt(date) {
  const next = new Date(date + 'T12:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
  const day = next.toISOString().slice(0, 10);
  const probe = new Date(day + 'T04:00:00Z');
  return etDate(probe) === day ? probe.getTime() : Date.parse(day + 'T05:00:00Z');
}
export function distance(a, b, limit = Infinity) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...next) > limit) return limit + 1;
    row = next;
  }
  return row[b.length];
}
export function matchAnswer(input, answers) {
  const key = normalize(input);
  if (!key || key.length > 256) return null;
  const entries = answers.flatMap(a => [a.answer, ...(a.aliases || [])].map(word => ({ word, a, key: normalize(word) })));
  const exact = entries.find(e => e.key === key);
  if (exact) return { ...exact.a, correction: key !== normalize(exact.a.answer) };
  const allowance = key.length < 4 ? 0 : key.length < 8 ? 1 : 2;
  const candidates = entries.map(e => ({ ...e, d: distance(key, e.key, allowance) })).filter(e => e.d <= allowance).sort((a, b) => a.d - b.d);
  if (candidates.length && (!candidates[1] || candidates[0].d < candidates[1].d || candidates[0].a.answer === candidates[1].a.answer)) return { ...candidates[0].a, correction: true };
  return null;
}
export function shareText(day, results) {
  const score = results.reduce((s, r) => s + r.score, 0);
  return `Puckit #${day} 🏒\n${score}/700 · ${score * 10}ft\n${results.map(r => TIERS[r.tier]?.emoji || '⬛').join('')}\nhttps://puckit.example`;
}
