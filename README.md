# River

A Texas Hold'em desktop app (Electron + React) for learning poker. You play no-limit hold'em against up to five bots,
each with its own style. Beginner mode adds a coach that shows your odds of winning against each opponent's likely
hands, the pot odds you need, your outs, and the best play with the reasons. Quiz mode lets you choose first and get graded.

- `npm run dev`: hot-reloading dev app
- `npm run web`: browser only, at http://localhost:5299
- `npm start`: build and run
- `npm run dist`: package `release/mac-arm64/River.app`
- `npm run release:local`: package, then replace the installed copy on the Desktop or in Applications
- `npm test`: engine tests (hand evaluator, odds, betting rules, side pots, coach)

The engine lives in `src/engine`: `evaluate.ts` scores 7-card hands, `equity.ts` runs a Monte Carlo against
opponents' estimated ranges, `game.ts` holds the betting rules and side pots, `coach.ts` gives the advice and
grades your choices, and `bot.ts` bends that advice by each bot's personality.

Play it in the browser: https://rajashravan.ca/poker/ (on a phone, add it to your home screen from the browser menu).
