# Devpost submission pack: Last Slice

Everything for the Devpost form, in the order the form asks for it. Copy each block as is.

---

## Project name

```
Last Slice
```

## Elevator pitch

```
You cut the cake. The guests pick first. You get the last slice. A one-minute daily puzzle for Reddit about reading people and sharing fairly.
```

## Thumbnail

Upload `docs/media/thumbnail.png` (1500 × 1000, 3:2).

---

## About the project

Paste everything below into the story box.

```markdown
## Inspiration

Everyone knows the fair way to share a cake between two people: one cuts, the other chooses. I wanted to know what happens when there are more people at the table and they all want different things. One wants the biggest piece. One only cares about the cherries. One will take anything as long as it has no nuts. And you, the one holding the knife, get whatever is left.

My first version was a plain "cut the shape into equal parts" game. A week in, I looked at what already existed and found that idea had been done many times. So on 19 November I threw the scoring away and rebuilt the game around the guests. That one change turned a steady-hand test into a puzzle about reading people.

## What it does

Last Slice is a daily game that runs inside a Reddit post. Every day there is one hand-drawn food and two to four guests, each with one visible taste. You swipe to cut the food into one piece per plate. Then the guests pick in order, each taking the piece they like best, and you eat the last slice.

- **Equal pieces score 100**, a fair share. **Reading the guests beats 100.** Give the cherry fan a small piece with all the cherries, split the rest evenly, and your slice is bigger than fair.
- **It teaches itself.** Guests introduce their rules on your first try, one line always says the next step, a live preview shows who would pick what before you serve, and the result card explains who took what and gives one tip for your next try.
- **Four tries a day, best one counts.** You can peek at the chef's best cut, but that ends your tries for the day.
- **A new table every day** at 00:00 UTC, the same for everyone: six foods, ten guests, bites taken out, wonky edges, and a weekly rhythm from an easy Monday to a five-plate Saturday party.

What makes it a Reddit game and not just a game on Reddit:

- A daily **leaderboard** with avatars, your rank and a chart of everyone's scores.
- A **crowd view** that draws every player's cut lines on the food.
- **First pick tomorrow:** the community votes on which guest picks first the next day, which changes the puzzle.
- **The Fair Table:** a shared daily goal. If 75% of players eat a fair share or better, the next day opens with a cherry on top.
- One-tap, spoiler-free **score sharing** in the comments, **streaks** with opt-in flair, a pinned comment with a question of the day, and a podium comment when each day ends.

## How we built it

Last Slice is built on **Devvit Web** with a **React** client and a **Hono** server in **TypeScript**.

- **Art and sound are made in code.** Every food, plate, topping and crumb is drawn on a canvas in one hand-inked style, the ten guests are SVG characters, and every sound is synthesized with the Web Audio API. The game ships no image or audio files.
- **The rules are shared code.** Cutting, guest picks and scoring are pure functions used by both the game and the server, covered by 50 automated tests. Cutting uses the polygon-clipping library and handles dented shapes such as bitten food.
- **The server is the referee.** The game sends only the player's swipes. The server replays them, calculates the score, and counts tries inside a Redis transaction. The chef's cut is never sent to a player who can still try again.
- **A built-in solver** checks every day before it is served. It must find a cut that gives the player at least a fair share, and its best result becomes the chef's score. 120 days are checked in advance.
- **Devvit features used:** Redis (leaderboards, streaks, votes), the scheduler (daily post), the Reddit API (posts, pinned and podium comments, user-submitted score comments, opt-in flair) and Devvit Journeys, with the end-of-game event sent from the server once the score is verified.

## Challenges we ran into

- **The first idea was not original.** Equal-area cutting already exists as a daily game. Rebuilding the core around guests with tastes, eleven days into the hackathon, was the hardest and best decision.
- **The obvious strategy broke the game.** With guests in place, the best play every day was to cut crumb-sized slivers for the picky ones. The "no crumbs" rule (every plate gets at least half a fair share) turned that into a real geometry puzzle.
- **People could not tell what to do.** The first colleagues I gave it to asked how many pieces to make and why they scored what they scored. I rebuilt the onboarding around doing, not reading: guest introductions, a hint line with real numbers, a live preview of the picks, and a result card that explains itself.
- **How much to show before serving.** Showing the exact size of your piece made the game trial and error, because undo is free. The preview now shows who picks what and only a rough tag for your piece: small, about fair, or big.
- **The solver was too slow at first.** One geometry library used arbitrary-precision maths and took about 30 ms per attempt. Switching libraries made it fast enough to check a day in a second or two.
- **A missed midnight.** One day the scheduled post did not appear. The daily job now runs every 30 minutes and every step is "at most once", so a missed run repairs itself.
- **Playing by the rules before approval.** Score comments are submitted as the player and reply to a pinned comment, streak flair asks first, and nothing is ever required to play.

## Accomplishments that we're proud of

- A rule you can explain in one sentence that still surprises people on day ten.
- A game that looks hand-made: one consistent inked style, drawn entirely in code.
- Every daily puzzle is proven fair before anyone plays it.
- Scores that cannot be faked, because the server replays every cut.
- The community shapes tomorrow's puzzle with a vote, and the solver still guarantees it is fair.
- It fits a 360 px phone with nothing scrolling, and the post in the feed never blocks scrolling.

## What we learned

- A fresh rule matters more than fresh art. The pivot did more for the game than any amount of polish.
- Watching someone play in silence is the fastest way to find what is unclear.
- Showing beats explaining. Every hint that worked was something the player could see happen.
- Small rules have large effects. "No crumbs" is one line of logic and it changed every day's best answer.
- On Reddit the other players are part of the game. The crowd view and the vote made it feel like a shared table.

## What's next for Last Slice

- **Player-made tables:** let the community design a cake and a guest list, checked by the solver before it goes live.
- **Seasonal menus and new guests** with new tastes.
- **Weekly standings** that forgive one bad day.
- **Subreddit rivalries:** the same cake in several communities, compared on a shared board.
- Publishing the app after the hackathon so any community can set a table.
```

---

## Built with

Add these tags one at a time:

```
devvit
reddit
typescript
react
hono
redis
node.js
vite
vitest
html5
canvas
css3
web-audio-api
svg
polygon-clipping
```

## "Try it out" links

Add each as its own link. Replace the post link with the newest post on the day you submit.

```
https://www.reddit.com/r/fair_slice1_dev4/
https://www.reddit.com/r/fair_slice1_dev4/comments/1y6kvp1/
https://developers.reddit.com/apps/fair-slice1
```

## Image gallery

Upload in this order (all 1500 × 1000, 3:2, under 1 MB each):

1. `docs/media/thumbnail.png`
2. `docs/media/gallery-1-how-it-works.png`
3. `docs/media/gallery-2-result.png`
4. `docs/media/gallery-3-community.png`
5. `docs/media/gallery-4-daily-menu.png`

Single phone screenshots, if you want more, are in `docs/media/screens/`.

## Video demo link

Upload your trailer to YouTube (public or unlisted) and paste the link. Keep it under one minute:
judges are not required to watch beyond that.

---

## Additional info (for judges)

| Field | What to enter |
| --- | --- |
| Sponsor / Special Prizes | Tick **Feedback Awards** if you fill in Reddit's developer survey. Tick **Devvit Helper Award** only if you have been helping others in r/Devvit or the Discord. |
| Reddit username | `u/Own_Telephone7128` |
| developers.reddit.com app page | `https://developers.reddit.com/apps/fair-slice1` |
| Link to test post | `https://www.reddit.com/r/fair_slice1_dev4/comments/1y6kvp1/` (use the newest post on submission day) |
| Nominate a most helpful user | Leave empty unless someone on r/Devvit or the Discord helped you. |
| Is this submission a ported game? | **No** |
| If this app is a port, link your original game | `N/A` |

---

## Subreddit page

Set these in **Mod Tools → Settings** for the demo subreddit.

| Setting | Value |
| --- | --- |
| Community type | **Public** (required by the hackathon) |
| Display name | `Last Slice` |
| Description | `A daily puzzle about sharing fairly. You cut the cake, the guests pick first, and you get the last slice. New table every day at 00:00 UTC.` |
| Community icon | `docs/media/subreddit-icon.png` |
| Banner | `docs/media/subreddit-banner.png` |
| User flair | Enable user flair, so players who opt in can show their streak |

Suggested rules for the sidebar:

1. Be kind.
2. No spoilers: do not post cut positions for today's cake until the next one is out.
3. Score shares go in the replies to the pinned comment.
