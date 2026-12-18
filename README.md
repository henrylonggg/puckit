# Puckit 🏒

An independent, open-source daily sports-trivia game. Seven prompts, 25 seconds each. Familiar answers float; rare answers drop. This release includes the home scene, all seven rounds, answer correction and rejection, six rarity tiers, animated descent, synthesized audio, surfacing, results, answer review, sharing, practice, settings, linemates and a browser stat sheet.

**Source:** this repository. Application code and original procedural assets are MIT licensed. Puckit is a fork of the open-source [OpenKrillion](https://github.com/VulcanEon/openkrillion.com-service) project, rebuilt with its own sports-trivia content, branding and hockey-themed visuals. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the separate treatment of fonts and provider icons.

## Run locally

Use Node.js 24 or newer and npm. No cloud account, API key, AI model, or production database is needed for the sample game.

```sh
git clone <your fork's URL>
cd puckit
npm ci
npm run build
npm run db:local
npm run dev
```

Open `http://localhost:3051`. Wrangler runs a local Worker, SQLite-backed D1, and local R2 emulation. Their data stays in the ignored `.wrangler/` folder. The zero database identifier in `wrangler.jsonc` is deliberately a placeholder; local development works with it.

The bundled sample bank is a pool of independently assembled prompts in `src/demo.mjs`, including a few "name any player who was ever on this roster" prompts with dozens of tiered answers each. Each day draws a seeded-random set of seven prompts from the pool (deterministic per day, so every player sees the same puzzle), which avoids the obvious short repeat cycle of a small rotation. Add more prompts to the `POOL` array to grow it further — see the note at the top of that file on why this content is hand-verified rather than generated live by an AI model.

## Architecture

```text
Browser: canvas rink + HTML game + Web Audio
                 |
                 v
Cloudflare Worker: server timing, matching, scoring, ownership
       |                       |
       v                       v
 D1 / local SQLite        private R2
 puzzles, runs, answers    public asset namespace
```

The server owns the score and round deadline. The essential `ok_player` cookie is HttpOnly, SameSite=Lax, and Secure over HTTPS. Answers are hidden until the game is completed. Daily results and practice are separate; population comparisons use this service's completed daily games.

`src/config.mjs` holds public product facts — including the site name, origin and repository URL, which you should update before deploying your own copy. The Worker renders `/llms.txt`, `/pricing.md`, `/models.md`, and `/llms-full.txt` from those same facts; `npm run build` also generates matching checked-in documentation snapshots. There are no AI models, paid plans, credits, subscriptions, account login, or multiplayer in this release.

The homepage includes a native, accessible expandable guide with over 1,500 English words. Its content is delivered in the initial HTML to every visitor. English and Chinese help/AI prompts are available through `?lang=en` and `?lang=zh`; game questions and the long reference guide currently remain English. Five local brand icons open public product questions in ChatGPT, Claude, Perplexity, Google AI Mode, and Grok. Opening a provider link does not guarantee its answer or a citation.

## Deploy your own copy

1. Run `npx wrangler login` in your own Cloudflare account.
2. Create resources: `npx wrangler d1 create YOUR_DATABASE` and `npx wrangler r2 bucket create YOUR_BUCKET`. Workers AI (used for Unlimited mode's live-generated prompts) needs no separate signup — the `ai` binding in `wrangler.jsonc` is enough, billed to the same account. Unlimited mode falls back to the static sample bank automatically if Workers AI isn't available.
3. Copy `wrangler.jsonc` to the ignored `wrangler.production.jsonc`. Set a unique Worker name, your database ID/name, bucket name, account ID, and `SITE_URL`. Set `LOCAL_DEVELOPMENT=false`.
4. Add your custom domain, or a zone route such as `example.com/*` when that host already has proxied DNS records. Set `workers_dev` as desired.
5. Update `src/config.mjs` (name, origin, repository URL) and public brand/guide copy for your own domain.
6. Optional runtime variables: `GA4_ID`, `CLARITY_ID`, `BING_VERIFY`, `GSC_VERIFY`. Set `SITE.analytics.plausible` in `src/config.mjs` if you run your own Plausible instance. Analytics only load on the configured production hostname, are disabled for automated browser runs, and never receive raw answers through custom events.
7. Apply migrations and publish:

```sh
npm run db:remote
npm run deploy
```

For an optional authenticated manual refresh of the sample content, set `ADMIN_TOKEN` and wire up your own content-sync endpoint; none is included out of the box since there is no live reference service. Never commit tokens, `.dev.vars`, production binding configuration, SQLite files, or bucket dumps.

The R2 bucket remains private. Only objects under `assets/` can be served through `/media/assets/...`. The build supplies static OG/favicon assets. If using R2 for a share image, upload `public/assets/og.png` to your bucket's `assets/og.png` key with `Content-Type: image/png`.

## Validation

```sh
npm test
npm run build
npm run check
node scripts/browser-audit.mjs http://localhost:3051 output/playwright/audit
npm run test:audio
npm run test:mobile
npm run test:art
```

The art audit samples five distance zones and all six outcome effects on desktop and mobile. Companion SVGs are generated from original pixel geometry in `scripts/pixel-art.mjs`; scenery is drawn and cached by `public/seascape.mjs`, without downloading any reference artwork at build or runtime. The mobile flow audit runs all seven rounds at 390×844 and checks a long question at 390×480 before restoring the viewport. The audio audit renders synthesized cues through OfflineAudioContext, checks envelopes, clipping, mute and countdown timing, and writes WAV samples under ignored `output/audio/`.

The unit/integration suite runs against an in-memory SQLite D1 adapter, including seven-round server scoring, duplicate protection, ownership, CSRF checks, deadline expiry, pause/resume, DST rollover, and the documentation/SEO contract. Browser validation uses installed Google Chrome (`channel: chrome`) and covers desktop/mobile, correction/rejection, seven rounds, results/review/share, reload, Chinese AI prompts, and a short mobile viewport. Install Chrome or change the browser channel for your environment. Production browser audits use practice mode to avoid contaminating daily population statistics.

Run artifacts are generated under ignored `output/`. `render_game_to_text()` exposes readable UI state; `advanceTime(ms)` is available only in local development for animation checks. Production timers use server deadlines.

## Project scope

This is an independent sports-trivia fork of the OpenKrillion project — it ships its own hockey-themed branding and visuals, and its own sports question bank, but reuses the underlying server-authoritative scoring engine. Animation curves, sounds, art details, and the sample content will keep evolving. Archive/themed packs, user accounts and paid features are outside this release.

Contributions and bug reports are welcome through this repository. Please avoid including credentials or private player data in issues.
