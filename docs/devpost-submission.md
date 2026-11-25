# Devpost submission text (draft)

Paste these into the Devpost form. Replace the two links marked TODO.

## Project name

Last Slice

## Tagline

You cut the cake. The guests pick first. You get the last slice.

## Links

- App listing: https://developers.reddit.com/apps/fair-slice1
- Demo post: TODO (the newest post in your public demo subreddit)
- Subreddit: TODO

## About the project

### What it is

Last Slice is a one-minute daily puzzle about sharing food fairly. Every day there is one hand-drawn
food (pizza, cherry pie, watermelon, revani, a chocolate bar or a cheese wedge) and two to four
guests. Each guest has one visible taste: the biggest piece, the smallest, the most cherries, the
fewest almonds, the most crust.

You swipe straight cuts to make one piece per plate. Then the guests choose in order, each taking
the piece they like best, and you eat what is left. Equal pieces score 100, a fair share. Reading
the guests beats 100: give the cherry fan a small piece with all the cherries, split the rest
evenly, and your last slice is bigger than fair.

### Why it is different

Cutting a shape into equal parts has been done many times. Here equal is only the starting point.
The score depends on who is at the table, what is on the food and the order they pick in, so the
puzzle is "I cut, you choose" fair division, not a steady-hand test. The same cake gives very
different answers with different guests.

### The daily loop

- A new cake at 00:00 UTC, the same for everyone, posted automatically (never twice).
- The week has a rhythm: Monday is gentle, Friday gives you two knives for four plates, Saturday is
  a party of five with a bite already taken out.
- Every day is proven solvable before it is served: a built-in solver must reach at least a fair
  share, and its best cut becomes the "Chef's best" to chase. 120 days are verified in advance.
- Four tries a day, best one counts. Peeking at the chef's cut ends your tries for the day.
- Streaks, with flair at 3, 7, 14, 30, 60 and 100 days. Older posts stay playable as an archive.

### It teaches itself

- On your first try each guest takes a short bow with their rule.
- One line under the guests always says the next step, with real numbers ("2 more pieces to go").
- Once every plate has a piece, little faces show who would pick what before you commit.
- Serve is never a dead button: tap it early and it says what is missing.
- After serving, guests say why they picked ("2 cherries!") and one coach tip says what to try next.

### Built for Reddit

- **The community shapes tomorrow:** after playing, everyone votes on who picks first tomorrow.
  The winner moves to the front of the queue, which changes the puzzle (the solver re-checks it).
- **The Fair Table:** a shared daily goal. If 75% of the table eats a fair share or better, the
  next day opens with a cherry on top, announced in the podium comment.
- Leaderboard with snoovatars, percentile and a score skyline marking fair, the chef and you.
- Crowd view: everyone's cut lines stacked on the food, so you can see how the community cut it.
- One-tap, spoiler-free score share (`Last Slice #15 🍕 Pizza · 112.4 ★ · 🔪🔪 · try 2/4 · 🔥7`),
  submitted as the player as a reply to the app's pinned comment, after a preview of the exact
  text. A Join button. Opt-in streak flair. None of them is ever required to play.
- A question a day in the pinned comment to get the thread talking.
- When a day ends the app comments the final podium on that day's post.
- Devvit Journeys: App.Ready, Journey.Start on the first committed cut, Progress per cut,
  Interactions, and Journey.End sent from the server once the score is verified.
- Scores are computed on the server by replaying the player's swipes; tries are counted in a Redis
  transaction; the chef's cut is only sent once a player's day is final.
- Logged-out visitors can play; user data expires after 30 days.

### How it is made

Devvit Web with React and a Hono server. All art is drawn in code on a canvas in one hand-inked
style; sounds are synthesized; there are no image or audio files. Game rules are pure functions
shared by client and server, covered by 49 unit tests. Cutting uses the polygon-clipping library
and handles concave shapes such as bitten food.

### How to try it

Open the demo post, tap **Cut the cake**, swipe across the food until every plate has a piece, and
tap **Serve**.
