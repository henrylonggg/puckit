export const SITE = {
  name: 'Puckit', origin: 'https://puckit.puckit.workers.dev',
  repository: 'https://github.com/henrylonggg/puckit',
  description: 'Play Puckit, a free open-source daily sports trivia game. Seven prompts, 25 seconds each. Think rare, drop deeper, and share your score.',
  title: 'Puckit — Play Free Daily Sports Trivia',
  languages: ['en', 'zh'], gameplayLanguage: 'en',
  price: { amount: 0, currency: 'USD', label: 'Free to play', checkout: false },
  rounds: 7, previewSeconds: 3, answerSeconds: 25, maxScore: 700, metresPerPoint: 10,
  models: [], credits: false, accounts: false,
  modes: ['daily', 'practice'],
  features: ['Daily seven-prompt sports trivia', 'Unlimited mode with live AI-generated questions and grading', 'Six rarity tiers', 'Typo correction with confirmation', 'Animated ice descent', 'Synthesized sound effects', 'Score and distance report', 'Answer review', 'Local history and streaks', 'Sport-by-sport stat breakdown', 'Shareable results', 'Low-power and colorblind modes'],
  analytics: { plausible: '' },
};
export const publicConfig = site => ({ name: site.name, origin: site.origin, repository: site.repository, price: site.price, rounds: site.rounds, previewSeconds: site.previewSeconds, answerSeconds: site.answerSeconds, maxScore: site.maxScore, metresPerPoint: site.metresPerPoint, models: site.models, credits: site.credits, accounts: site.accounts, modes: site.modes, features: site.features, languages: site.languages, gameplayLanguage: site.gameplayLanguage });
