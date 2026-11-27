<h1 align="center">Last Slice</h1>

<p align="center">
  <b>You cut the cake. The guests pick first. You get the last slice.</b><br />
  A one-minute daily puzzle for Reddit about reading people and sharing fairly.
</p>

<p align="center">
  <a href="https://www.reddit.com/r/fair_slice1_dev4/"><b>Play on Reddit</b></a> ·
  <a href="https://developers.reddit.com/apps/fair-slice1">App page</a> ·
  <a href="#how-to-play">How to play</a> ·
  <a href="#screenshots">Screenshots</a>
</p>

<p align="center">
  <a href="https://github.com/yashhhYB/last-slice/actions/workflows/ci.yml"><img src="https://github.com/yashhhYB/last-slice/actions/workflows/ci.yml/badge.svg" alt="Tests" /></a>
  <img src="https://img.shields.io/badge/Reddit-Devvit%20Web-FF4500?logo=reddit&logoColor=white" alt="Built on Devvit Web" />
  <img src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
</p>

<p align="center">
  <img src="docs/media/app-post/LastSlice_app_post_loop.gif" alt="Last Slice: a pizza being cut for two guests and you" width="820" />
</p>

Last Slice is a daily puzzle game for Reddit about sharing food fairly. It runs inside a Reddit
post, takes about a minute to play, and gives everyone in the community the same new puzzle every
day. It was built for Reddit's Game of the Day Hackathon (November 2026).

| | |
| --- | --- |
| **Platform** | Reddit, built on Devvit Web (interactive posts) |
| **Play time** | About one minute, up to four tries a day |
| **New puzzle** | Every day at 00:00 UTC, the same for everyone |
| **Works on** | Reddit mobile apps and desktop web; logged-out visitors can play too |
| **Status** | Uploaded for playtesting; not published |

## Contents

- [The idea](#the-idea)
- [Screenshots](#screenshots)
- [How to play](#how-to-play)
- [The guests](#the-guests)
- [Scoring and tries](#scoring-and-tries)
- [A new table every day](#a-new-table-every-day)
- [Community features](#community-features)
- [Fair play](#fair-play)
- [For moderators](#for-moderators)
- [What the app stores](#what-the-app-stores)
- [How it is built](#how-it-is-built)
- [Development](#development)
- [Credits and licences](#credits-and-licences)

## The idea

Every day there is one hand-drawn food (a pizza, a cherry pie, a watermelon slice, a tray of
revani, a chocolate bar or a cheese wedge) and two to four guests. Each guest has one visible
taste. You cut the food into one piece per plate. Then the guests choose in order, each taking the
piece they like best, and you eat whatever is left.

Cut everything equal and you get exactly a fair share: a score of **100**. Read the guests and you
can do better. Give the cherry fan a small piece with all the cherries, split the rest evenly, and
your last slice is bigger than fair.

It is the old "I cut, you choose" rule for sharing fairly, turned into a puzzle about reading
people. It is not a steady-hand test of cutting shapes in half.

## Screenshots

**Read the guests, then cut.** Each guest shows one taste and they pick in order.

![Guests introduce their tastes, a swipe cuts the pizza, and a preview shows who would pick which piece](docs/media/gallery-1-how-it-works.png)

**See exactly why you scored.** Who took what, one tip for your next try, and the chef's best cut.

![The guests take their pieces, the result card with score and coach tip, and the chef's cut](docs/media/gallery-2-result.png)

**One table for the whole community.** A daily leaderboard, everyone's cut lines, a shared goal and
a vote for tomorrow. (Player names in this image are sample data from the local preview.)

![Start screen with the Fair Table meter, the crowd view with everyone's cut lines, and the vote for tomorrow](docs/media/gallery-3-community.png)

**A fresh, fair puzzle every day.** Six foods, all drawn in code.

![The six foods: cherry pie, pizza, watermelon, revani, chocolate bar and cheese](docs/media/gallery-4-daily-menu.png)

<p align="center">
  <img src="docs/media/screens/p-start.png" alt="Start screen" width="195" />
  <img src="docs/media/screens/p-cut.png" alt="Cutting the pizza" width="195" />
  <img src="docs/media/screens/p-preview.png" alt="Preview of who picks what" width="195" />
  <img src="docs/media/screens/p-result.png" alt="Result card" width="195" />
</p>

## How to play

1. Open today's post and tap **Cut the cake**.
2. **Swipe** across the food to cut. Each swipe is one straight cut, and it goes through every
   piece it touches. You have a limited number of knives. **Undo** is free until you serve.
3. Make **one piece per plate**: one for each guest and one for you.
4. When every plate has a piece, small faces show **who would pick which piece**, and yours glows.
   You can still undo and adjust.
5. Tap **Serve**. The guests take their pieces one by one and say why. The last piece is yours.

The game explains itself while you play. On your first try each guest introduces their rule, a
single line under the guests always states the next step ("2 more pieces to go"), tapping a guest
repeats their rule, tapping Serve too early says what is missing, and the **?** button lists the
rules in six short lines.

**No crumbs:** every plate must get at least half a fair share, or the food cannot be served.

## The guests

Guests pick in the order shown, left to right.

| Guest | Takes the piece with… |
| --- | --- |
| Bo | the biggest size |
| Dot | the smallest size |
| Gran | the most crust (outer edge) |
| Kiki, Nell, Pep, Sam | the most cherries, almonds, pepperoni, holes |
| Nate, Ollie, Sid | the fewest almonds, olives, seeds |

Ties go to the bigger piece (for Dot, the smaller one).

## Scoring and tries

**Score = your piece ÷ a fair share × 100.** With four plates a fair share is 25% of the food, so
eating 30% scores 120.

- **Four tries a day; your best one counts.** Each try starts with a fresh, uncut food, and your
  previous cut stays visible as faint dotted lines.
- After each try the result card shows who took what and why, how far you are from the chef, and
  one tip for your next try.
- **The chef's cut** is the best cut found by the game's solver. You can peek at it at any time,
  but peeking makes your best score final for the day (you are warned first). Using all four tries
  unlocks it automatically.

## A new table every day

- A new food at **00:00 UTC**, numbered from Day 1 (19 November 2026).
- Each day is generated from its date: the food, its outline, the toppings, the guests, the number
  of knives, and quirks such as a bite already taken out or a wonky edge.
- Every food appears once every six days and never two days running.
- The week has a rhythm. **Monday** is gentle (two guests, two knives). **Friday** gives you two
  knives for four plates, so your cuts must cross. **Saturday** is a party of five, always with a
  quirk.
- **Every day is checked before it is served.** A built-in solver must find a cut that gives the
  player at least a fair share; if it cannot, that day is generated again. The first 120 days are
  checked in advance and covered by automated tests; later days are checked by the server.
- Older posts stay playable as an archive, each with its own leaderboard.

## Community features

- **Leaderboard** for each day, with avatars, your rank, the share of players you beat, and a
  chart of everyone's scores marking a fair share, the chef and you.
- **Crowd view:** everyone's cut lines drawn on the food, so you can see how the community cut it.
- **First pick tomorrow:** after playing, vote between tomorrow's first two guests. At midnight UTC
  the winner moves to the front of the queue. That changes the puzzle, and the solver checks the
  new order before it is used.
- **The Fair Table:** a shared daily goal shown on the start screen. If 75% of the day's players
  eat a fair share or better, the next day opens with a cherry on top.
- **Streaks** for playing on consecutive days. Showing your streak as user flair is **opt-in**.
- **Score sharing:** one tap posts a short, spoiler-free line such as
  `Last Slice #15 🍕 Pizza · 112.4 ★ · 🔪🔪 · try 2/4 · 🔥7` as a reply to the app's pinned comment.
  You see the exact text and confirm before anything is posted.
- **A pinned comment** on each day's post introduces the guests and asks a question of the day.
- **A podium comment** on yesterday's post announces the final top three when the day ends.
- **Join** button for the community on the result card.

Sharing, joining, voting and flair are always optional. None of them is needed to play.

## Fair play

- **Scores are worked out by the server.** The game sends only your swipes; the server replays
  them with the same rules and calculates the score itself.
- **Four tries per player per day** are counted on the server, so reloading or using a second
  device does not give extra tries.
- **The chef's cut is never sent to a player who can still try again.**
- Ties on the leaderboard go to whoever reached the score first.

## For moderators

Last Slice needs no configuration.

1. **Install** the app on your subreddit. It posts today's puzzle straight away.
2. From then on it **posts each day's puzzle automatically**. The app checks every 30 minutes that
   today's post exists, so a missed run is repaired by the next one, and a day is never posted twice.
3. Two actions are available in the subreddit menu:
   - **Post today's Last Slice** posts today's puzzle now, or opens it if it already exists.
   - **Post the last 7 days of Last Slice** adds the past week as playable archive posts.
4. **Streak flair** needs user flair to be enabled in your community. Without it the game works
   the same.

Questions or problems: message u/Own_Telephone7128.

## What the app stores

Only what the game needs, in Reddit's own storage for your subreddit. Nothing is sent outside
Reddit, and there are no ads and no payments.

- Your best score for a day, the cuts of that try, and how many tries you used.
- Your username and avatar, to show you on the leaderboard.
- Your streak, days played and average score.
- Your vote for tomorrow, and whether you chose to show streak flair.

All of it is deleted automatically 30 days after it was last updated. The app never posts,
comments, changes flair or subscribes for you unless you tap the button for it and confirm.

## How it is built

- **Devvit Web** with a **React** client and a **Hono** server, using Redis, the scheduler, the
  Reddit API and Devvit Journeys.
- **All art is drawn in code** on a canvas in one hand-inked style. Sounds are synthesized. There
  are no image or audio files in the game.
- **Game rules are shared code**, used by both the game and the server and covered by 50 automated
  tests. Cutting uses the `polygon-clipping` library and handles dented shapes such as bitten food.
- **Devvit Journeys:** `App.Ready` when the game is interactive, `Journey.Start` on the first
  committed cut, `Journey.Progress` after each cut, `Journey.Interaction` for actions such as undo,
  retry and voting, and `Journey.End` sent from the server once the score is verified.
- Fits a 360 px wide phone with nothing scrolling. The post in the feed uses taps only, so the
  feed scrolls past it freely.

```
src/shared/   game rules, daily menu generator, solver, tests
src/server/   server routes, storage, daily post, scheduler
src/client/   start screen, game screen, canvas renderer, art
docs/media/   cover image, gallery images, subreddit icon and banner
assets/       app icon
scripts/      solver pre-check for the daily menu
```

## Development

```
npm install
npm test               # automated tests
npm run test:types     # TypeScript check
npm run dev:local      # play in a browser without Reddit: http://localhost:5173/game.html
                       #   add ?date=2026-11-28 for another day, &fresh to replay
npm run dev            # playtest on your Reddit test subreddit
npm run precompute     # re-check the first 120 days with the solver
```

## Credits and licences

- Fonts: **Lilita One** and **Patrick Hand**, SIL Open Font License 1.1.
- **polygon-clipping**, **React** and **Hono**, MIT licence.
- All artwork and sound were made for this game. No third-party images, icons or audio are used.
- Accessibility: text contrast checked on every background, toppings differ by shape as well as
  colour, tap targets are 36 px or larger, keyboard focus is visible, and motion is reduced when
  the device asks for it.

Made by u/Own_Telephone7128 for Reddit's Game of the Day Hackathon, November 2026.
