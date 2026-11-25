# 🍰 Last Slice

**You cut the cake. The guests pick first. You get the last slice.**

Last Slice is a daily fair-division puzzle for Reddit, built with Devvit Web. Every day there is one
hand-drawn food — revani, pizza, cherry pie, watermelon, a chocolate bar or a cheese wedge — and a
few hungry guests, each with one visible taste. You swipe straight cuts to make one plate per guest
plus one for you. Then you serve: the guests choose in order, each grabbing the piece *they* like
best, and you eat whatever is left.

Cut everything equal and you score **100** (a fair share). Read the guests and you can beat fair:
give Kiki the cherry fan a small piece with all the cherries, split the rest evenly, and the last
slice is bigger than a fair share. It is the classic "I cut, you choose" idea turned into a
one-minute daily puzzle.

## How to play

1. Open today's post and tap **Cut the cake**.
2. Look at the guests along the top, in picking order:
   | Guest | Takes… |
   | --- | --- |
   | 😋 Bo | the biggest piece |
   | 🤏 Dot | the smallest piece |
   | 👵 Gran | the piece with the most crust (outer edge) |
   | 🍒 Kiki / 🥜 Nell / 🍕 Pep / 🐭 Sam | the piece with the most cherries / almonds / pepperoni / holes |
   | 🙅 Nate / 🫒 Ollie / 🍉 Sid | the piece with the fewest almonds / olives / seeds |

   Ties always go to the bigger piece (the smaller one, for Dot).
3. **Swipe** to cut. A swipe cuts straight through every piece it touches, so you can cut the
   whole food or just one piece. You have a few knives (cuts); **Undo** is free until you serve.
4. Make exactly one piece per plate. **No crumbs:** every plate needs at least half a fair share,
   or the guests refuse to sit down.
5. Once every plate has a piece, little faces show **who would pick what** and your piece glows,
   so you can still undo and adjust.
6. **Serve.** Guests hop onto their pieces one by one, saying why ("2 cherries!"); the last piece
   is yours. A one-line **coach tip** then says what cost you most and what to try next.

The game teaches itself as you go: on your first try each guest takes a short bow with their rule,
the hint line always states the next step ("2 more pieces to go"), tapping a guest repeats their
rule, tapping Serve too early says what is missing, and "?" opens six one-line rules.

**Score = your piece ÷ a fair share × 100.** 100 is perfectly fair. The chef's best for the day is
shown afterwards, along with how the chef cut it.

**Four tries a day; your best one counts.** Each try starts from a fresh cake. The chef's cut stays
locked while you still have tries: you can peek at it any time, but peeking makes your best score
final for the day (you are warned first). Using all four tries unlocks it automatically.

## The daily menu

* A new food at **00:00 UTC**, the same for everyone in the world, numbered from Day #1 (Nov 19, 2026).
* Generated from the date: food, outline, toppings, guests, knives and quirks (a bite taken out, a
  wonky edge). Every food appears once every six days, never twice in a row.
* A weekday rhythm: **Monday** is gentle (2 guests, 2 knives), **Friday** gives you only 2 knives
  for 4 plates (you must cross your cuts), **Saturday** is a party (4 guests, 3 knives, always a quirk).
* **Every day is verified solvable.** A built-in solver (random restarts + hill climbing over knife
  strokes) must reach at least a fair share before a day can be served; if not, the day is re-rolled.
  The first 120 days are verified at build time (`npm run precompute`, saved to
  `src/server/days.generated.json` and checked by unit tests); later days are verified by the server
  the first time they are needed and cached.

## The Reddit layer

* **Daily post** at 00:00 UTC via the Devvit scheduler, with duplicate protection (a day is claimed
  atomically with `hSetNX` before posting). Moderators can also post today's cake from the
  subreddit menu; it never double-posts.
* **Four tries per user per day, best counts**, enforced on the server in a Redis transaction (two
  quick serves can't share a try). The client sends only its swipes; the server replays them with
  the same shared code and computes the score itself. The chef's cut is only sent to a player
  once their day is final (peeked or out of tries), so it can't be copied into a retry.
* **Leaderboard and percentile:** "better than 82% · #4 of 23", a score histogram with your bar and
  the chef's best, and the top 3 with snoovatars.
* **Crowd view:** after you serve, see every player's cut lines stacked on the food (where most
  people cut glows red), next to your cut and the chef's cut.
* **Streaks** for playing today's cake on consecutive days. **Streak flair is opt-in:** tap your
  streak on the result card and choose "Show it"; nothing is put on your account unless you say so.
* **"Who picks first tomorrow?"** After playing, vote between tomorrow's first two guests. At
  midnight UTC the winner moves to the front of the queue, which changes the puzzle. The solver
  re-checks the re-ordered day; if it could not be cut fairly the menu's own order is kept.
* **The Fair Table:** a community meter on the start screen showing how much of today's table ate
  a fair share or better. Reach 75% together and the next day's start screen gets a cherry on top
  (cosmetic only), announced in the podium comment.
* **Your numbers** on the start screen: days played, average and best.
* **A question a day** in the app's pinned comment, to start the thread.
* **One-tap result comment:** a compact, spoiler-free line such as
  `Last Slice #15 🍕 Pizza · 112.4 ★ · 🔪🔪 · try 2/4 · 🔥7`, submitted as you, only after you
  confirm a preview of the exact text, and posted as a reply to the app's pinned comment so score shares stay in one thread
  (spoiler-free: no cut positions). Until Reddit has reviewed the app, Reddit itself posts these
  from the app's account; the confirm sheet says so and the text names you.
* **Join r/…** button on the result card. Neither sharing nor joining is ever required to play.
* **Podium comment:** when a day ends, the app comments the final top 3, player count, median and
  chef's best on that day's post.
* **Archive play:** older posts still work and are ranked on their own day (no streak).
* **Logged-out players** can play; their score is shown but not saved, with a log-in prompt.
* **Devvit Journeys:** `App.Ready` when the game is interactive, `Journey.Start` on the first
  committed cut (never on a view), `Journey.Progress` after each cut, `Journey.Interaction` for
  undo, result views, comment and join, and `Journey.End` sent **from the server** when a score is
  verified, so it cannot be faked from the browser. (Events are dropped until the app is allowlisted.)

## Look and feel

Everything is drawn in code on a canvas in one hand-inked style: thick outlines, baked textures,
syrup gloss, crumbs. Each cut has a knife trail, a flash, a little screen shake, scattering crumbs,
a synthesized slice sound and a haptic tick; pieces spring apart. Ten guests are hand-drawn SVG
characters. Fonts are Lilita One and Patrick Hand, bundled. The game fits a 360-px phone with
nothing scrolling and swipes never scroll the page; the inline feed post only uses taps, so the feed
scrolls past it freely (per Reddit's scroll-trap guidelines).

## Under the hood

```
src/shared/   pure game logic + unit tests (Vitest)
  geometry.ts   polygon area/centroid, swipe hit-tests, line splitting via polygon-clipping
  game.ts       cutting, undo, no-crumbs rule, toppings per piece, crust length, guest picks, score
  menu.ts       daily level generator (seeded from the UTC date)
  solver.ts     the chef: finds a strong cut, proves a day is fair
src/server/   Hono server on Devvit Web: /api/today, /api/serve, /api/comment, /api/subscribe,
              Journeys endpoints, scheduler, menu action, install trigger
src/client/   React: inline start screen (splash) and expanded game; canvas board renderer
```

Cutting handles concave shapes (bitten food): a cut through a dent can produce three or more
pieces. Clipping uses the well-tested `polygon-clipping` library.

**Redis:** `ls:{date}:res` (hash: best try, tries used, locked), `ls:{date}:lb` (sorted set: score, then earlier play),
`ls:{date}:hist`, `ls:user:{id}` (streak), `ls:posts` (daily post de-duplication). Every key that
mentions a player expires after 30 days, as the Devvit Rules recommend.

## For moderators: setting it up

Last Slice needs no configuration.

1. **Install** the app on your subreddit. It posts today's cake straight away.
2. **Every day at 00:00 UTC** it posts the new cake by itself, pins a short comment introducing
   the day's guests, and comments yesterday's final podium on yesterday's post.
3. **Post manually** if you ever need to: subreddit menu → *Post today's Last Slice*. It never
   posts the same day twice; if today's post exists it simply opens it.
4. **Streak flair** (optional, and opt-in for each player): players who choose it get a
   "🔥 7-day slicer" style user flair. This needs user flair to be enabled in your community; if it
   is not, the game works the same without it.

Older posts keep working as an archive, each ranked on its own day.

## What the app stores

Only what the game needs, in Reddit's own Devvit storage for your subreddit (nothing leaves Reddit,
no external services, no ads, no payments):

* your best score for a day, the knife strokes of that cut, and how many tries you used;
* your username and avatar picture, to show you on the leaderboard;
* your current and best streak, days played and average score;
* your vote for tomorrow's first picker, and whether you chose to show streak flair.

All of it is deleted automatically 30 days after it was last updated. The app never posts,
comments or subscribes for you unless you tap the button for it and confirm.

Questions or problems: message u/Own_Telephone7128 or post in the game's subreddit.

## Credits and licences

* Fonts: **Lilita One** and **Patrick Hand** (SIL Open Font License 1.1), bundled via Fontsource.
* **polygon-clipping** (MIT) for cutting shapes; **React** (MIT); **Hono** (MIT).
* All artwork is drawn in code for this game and all sounds are synthesized; there are no
  third-party images, icons or audio files.
* Accessibility: text contrast checked against the cream and gingham backgrounds, toppings differ
  by shape as well as colour, tap targets are 36–44 px or larger, keyboard focus is visible, and
  screen shake and flying crumbs are reduced when the device asks for reduced motion.

## Development

```
npm install
npm test               # game logic tests
npm run test:types     # TypeScript
npm run dev:local      # game in a browser without Reddit: http://localhost:5173/game.html
                       #   ?date=2026-11-28 to try another day, &fresh to replay
npm run dev            # devvit playtest on your test subreddit
npm run precompute     # re-verify the first 120 days
```

This app is uploaded for playtesting only and is not published.
