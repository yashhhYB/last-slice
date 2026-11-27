# Fair Slice — daily food-cutting game for Reddit (Devvit Web, React)

## Goal
Hackathon entry, deadline Dec 8 2026 6pm PT. Judged equally on Delightful UX,
Polish, Reddit-y, Daily Content. Ties break on Delightful UX.

## Game ("Last Slice" — display name; app slug stays fair-slice1)
Pivoted on 2026-11-19 after originality research (equal-area cutting already
exists as Cutle, Daily Slice, Slice It!). One food per day, same for every
player, with 2–4 guests shown in picking order, each with one visible taste
(biggest, smallest, most crust, most X, fewest X). Swipe straight cuts to make
one plate per guest plus yours. Guests pick in order; you get the last slice.
No crumbs: every piece must be ≥ half a fair share or Serve is disabled.
Score = your piece ÷ fair share × 100 (100 = fair; reading tastes can beat it).
4 tries per day, best counts (changed from one attempt on 2026-11-19 at the
user's request); Undo works only before Serve. Peeking at the chef's cut ends
the day's tries (warn first); chef cuts are only sent once the day is final. After Serve: one result card
with Your cut / Crowd / Chef's cut views.

## Teaching the game (added 2026-11-24 after colleagues could not tell what to do)
- The one-line hint under the guests is the coach: it always states the next step
  with real numbers ("Make 4 pieces, one per plate" → "2 more pieces to go" → "They'll
  pick like this"). Keep every hint and help line to ONE line at 360px.
- First try of a day: guest cards take turns in the spotlight with their rule (never
  blocking; any touch ends it). Guest cards are tappable for their rule; "?" opens help.
- When pieces = plates, ghost faces preview who would pick what (shares stay hidden
  until Serve). Serve is never a dead button: tapping early explains what is missing.
- Result card: "you ate X% · fair is Y%" plus one coach tip (src/shared/coach.ts, tested).

## Community layer (added 2026-11-25 from the user's winning-plan research)
- "Who picks first tomorrow?" vote between tomorrow's first two guests; settled by the first
  request of the day in getDay (src/server/core/days.ts), re-verified by the solver.
- Fair Table meter (share of players at ≥100, goal 75%) on the start screen and podium comment.
- Streak flair is OPT-IN (Devvit Rules: consent before changing a user's account).
- Score shares: shareLine() in src/shared/share.ts, submitted runAs USER as a reply to the
  app's pinned comment. Pinned comment carries a daily question.
- Before serving, the player's piece only gets a rough tag (small / about fair / big). Never
  show its exact size before Serve: with free Undo that would make the game trial and error.
- Daily post is self-healing (added 2026-11-27 after the Nov 27 midnight run produced nothing,
  cause unknown): the scheduler runs every 30 minutes, every step is "at most once", and a visit
  to any older post also makes sure today's post exists. Never go back to a single midnight run.
- Voting works from any post, not only today's. Submission assets live in docs/media/ and the
  Devpost text in docs/devpost-submission.md.
- Decided against a separate practice plate (the brief says minimise setup screens); revisit
  only if hallway tests still show confusion.

## Daily menu (seeded from the UTC date, shown in local date)
Rotate real foods: revani tray, pizza, watermelon slice, chocolate bar,
croissant, cheese wedge, paratha, pie. Each day varies: piece count, cuts
allowed, toppings (almonds, cherries, pepperoni) that must be shared equally,
and irregularities (a bite missing, an uneven edge).
Mon easiest, Sat hardest. Server must verify a ≥99 score is achievable
(solver in src/shared/solver.ts; first 45 days pre-verified by `npm run precompute`).
Foods drawn so far: revani, pizza, cherry pie, watermelon, chocolate bar, cheese.

## Look and feel (most important)
- Food drawn in code (canvas/SVG) in ONE consistent hand-made style: thick
  outlines, texture, syrup gloss, crumbs. No stock UI kit, no default fonts.
- Every cut has juice: knife trail, pieces slide apart, crumbs, sound.
- Phone first (360px wide), must also fit desktop. Nothing scrolls. The swipe
  must never scroll the page.
- No instruction text longer than one line. The first swipe teaches the game.
- Start screen: name, one-line goal, date, day number, streak, Play.
- Exactly one end screen.

## Reddit layer
Leaderboard and percentile, streaks, crowd cut-line heatmap, one-tap result
comment, subscribe prompt, streak flair, daily auto-post, Devvit Journeys events.

## Rules for you
- Before using any Devvit capability (Redis, scheduler, Reddit API, Journeys,
  realtime), read the current docs at developers.reddit.com/docs. Do not guess
  API names or limits. (That site blocks automated fetches; the same docs are
  in github.com/reddit/devvit-docs, and the installed @devvit/* type
  declarations are authoritative for API names.)
- Inline (splash) view must not trap feed scrolling: no touch-action/overscroll
  locking outside game.css (expanded view only).
- Cutting must handle concave shapes; use a tested polygon-clipping library.
- Game logic lives in src/shared as pure functions with unit tests.
- Never run `npm run launch`. The app must stay unpublished for the hackathon.
- Work one milestone at a time, then stop and tell me what to test on my phone.

## Milestones
1. ✅ One hard-coded revani tray: cut, shares, Serve, score. Feels great on phone.
2. ✅ Daily menu generator with solvability check, 30 days pre-verified (45 done).
3. ✅ Server: one attempt per user, leaderboard, percentile, streak (+ flair).
4. ✅ Start screen and single result card with comment and subscribe.
5. ✅ Crowd heatmap reveal and Journeys events.
6. ✅ Daily scheduled post with duplicate protection (+ podium comment).
7. Polish only: art, sound, animation, loading speed, error states — after
   real-phone playtests. Also before Dec 8: demo subreddit (<200 members, public,
   or devvit-dev-bot installed per the official rules), ≤55 s video, screenshots, Devpost text.
