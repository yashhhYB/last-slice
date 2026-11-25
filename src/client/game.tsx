import './base.css';
import './game.css';

import { canRunAsUser, navigateTo, showLoginPrompt, showToast } from '@devvit/web/client';
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { histBucket, HIST_BUCKETS, type ResultResponse, type TodayResponse } from '../shared/api';
import { formatCountdown, formatDayShort } from '../shared/dates';
import {
  applyCut,
  canServe,
  canUndo,
  crumbs,
  cutsLeft,
  newGame,
  replay,
  serve,
  undo,
  verdict,
  type Cut,
  type GameState,
  type ServeResult,
} from '../shared/game';
import { coachTip, pickReason } from '../shared/coach';
import type { Pt } from '../shared/geometry';
import { FOODS, GUESTS, plates, tasteSentence, type GuestId, type Level } from '../shared/level';
import { shareLine } from '../shared/share';
import { voteShares } from '../shared/vote';
import { fetchToday, isOffline, postComment, postFlair, postPeek, postServe, postSubscribe, postVote, track } from './api';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';
import { BoardView, type BoardView3 } from './board';
import { Confetti } from './Confetti';
import { Face, TasteChip, YouFace, youLine } from './Face';
import {
  BladeIcon,
  ChatIcon,
  EyesIcon,
  FlameIcon,
  HelpIcon,
  KnifeIcon,
  LockIcon,
  PlateIcon,
  PlusIcon,
  RetryIcon,
  SliceIcon,
  SoundIcon,
  StarIcon,
  UndoIcon,
} from './icons';

type Phase = 'play' | 'serving' | 'result';
type Seat = GuestId | 'you';

const PICK_START_MS = 450;
const PICK_STEP_MS = 620;

const Header = ({
  today,
  muted,
  onMute,
  onHelp,
}: {
  today: TodayResponse;
  muted: boolean;
  onMute: () => void;
  onHelp: () => void;
}) => (
  <header className="top">
    <div className="top__row">
      <h1 className="wordmark">
        Last <span>Slice</span>
      </h1>
      <span className="daychip">
        #{today.level.dayNumber} · {formatDayShort(today.level.date)}
      </span>
      <span className="top__btns">
        <button className="btn btn--round btn--small" onClick={onHelp} aria-label="How to play">
          <HelpIcon />
        </button>
        <button className="btn btn--round btn--small" onClick={onMute} aria-label={muted ? 'Sound on' : 'Sound off'}>
          <SoundIcon off={muted} />
        </button>
      </span>
    </div>
  </header>
);

/** What the hint line says when a guest (or you) is in the spotlight. */
const spotLine = (level: Level, index: number): string => {
  const g = level.guests[index];
  return g ? `${g.name} ${tasteSentence(g.taste)}.` : 'You get the piece nobody took. Make it big!';
};

const GuestBar = ({
  level,
  picked,
  current,
  onTap,
}: {
  level: Level;
  picked: number;
  /** The card in the spotlight: the guest picking now, being introduced, or tapped. */
  current: number;
  onTap: (index: number) => void;
}) => (
  <ol className={`guests guests--${level.guests.length + 1}`} aria-label="Picking order. Tap a guest for their rule.">
    {level.guests.map((g, i) => (
      <li key={g.id} style={{ animationDelay: `${i * 0.37}s` }}>
        <button
          className={`guest ${i < picked ? 'guest--done' : ''} ${i === current ? 'guest--up' : ''}`}
          onClick={() => onTap(i)}
          aria-label={`${i + 1}. ${g.name} ${tasteSentence(g.taste)}`}
        >
          <span className="guest__n">{i + 1}</span>
          <Face id={g.id} size={38} mood={i < picked ? 'eating' : 'idle'} />
          <span className="guest__name">{g.name}</span>
          <TasteChip taste={g.taste} />
        </button>
      </li>
    ))}
    <li>
      <button
        className={`guest guest--you ${current === level.guests.length ? 'guest--up' : ''}`}
        onClick={() => onTap(level.guests.length)}
        aria-label="You get the last slice"
      >
        <span className="guest__n">{level.guests.length + 1}</span>
        <YouFace size={38} />
        <span className="guest__name">You</span>
        <span className="taste">Last slice</span>
      </button>
    </li>
  </ol>
);

/** The whole game in five short lines, for anyone who taps "?". */
const HelpSheet = ({ level, onClose }: { level: Level; onClose: () => void }) => (
  <div className="sheet help" role="dialog" aria-label="How to play">
    <p className="sheet__title">How to play</p>
    <ol className="help__list">
      <li>
        <span className="help__icon"><BladeIcon /></span>Swipe to cut. One knife, one cut.
      </li>
      <li>
        <span className="help__icon"><PlateIcon /></span>Make {plates(level)} pieces: one per plate.
      </li>
      <li>
        <span className="help__icon"><SliceIcon tiny /></span>No crumbs: tiny pieces can’t be served.
      </li>
      <li>
        <span className="help__icon"><EyesIcon /></span>Guests pick in order, by taste.
      </li>
      <li>
        <span className="help__icon"><SliceIcon /></span>You get the last piece. Go big!
      </li>
      <li>
        <span className="help__icon"><StarIcon size={22} /></span>100 = a fair share. 4 tries, best counts.
      </li>
    </ol>
    <button className="btn btn--serve" onClick={onClose}>
      Got it
    </button>
  </div>
);

/** Little cake slices: one per try, filled when used. */
const TryPips = ({ used, max }: { used: number; max: number }) => (
  <span className="trypips" aria-label={`Try ${Math.min(used, max)} of ${max}`}>
    {Array.from({ length: max }, (_, i) => (
      <svg key={i} viewBox="-12 -12 24 24" className={i < used ? 'trypip trypip--used' : 'trypip'} aria-hidden="true">
        <path d="M-10 8 L10 8 L0 -10 Z" strokeLinejoin="round" />
      </svg>
    ))}
  </span>
);

/** Where a score sits on the track, as a percentage from the left. */
const trackPos = (score: number, lo: number, hi: number): number =>
  Math.max(0, Math.min(100, ((score / 10 - lo) / (hi - lo + 1)) * 100));

/**
 * Everyone's scores as a little skyline, with the three numbers that matter labelled:
 * a fair share (100), the chef's best, and you.
 */
const ScoreTrack = ({ result }: { result: ResultResponse }) => {
  const mine = histBucket(result.score);
  const chef = histBucket(result.chef.score);
  const used = result.stats.histogram.map((v, i) => (v > 0 || i === mine || i === chef || i === 10 ? i : -1)).filter((i) => i >= 0);
  let lo = Math.max(0, Math.min(...used) - 1);
  let hi = Math.min(HIST_BUCKETS - 1, Math.max(...used) + 1);
  while (hi - lo < 9) {
    if (lo > 0) lo--;
    if (hi - lo < 9 && hi < HIST_BUCKETS - 1) hi++;
    if (lo === 0 && hi === HIST_BUCKETS - 1) break;
  }
  const bars = result.stats.histogram.slice(lo, hi + 1);
  const max = Math.max(1, ...bars);
  return (
    <div className="track" aria-label={`Scores today. Fair share 100, chef ${result.chef.score.toFixed(0)}, you ${result.score.toFixed(0)}.`}>
      <div className="track__bars">
        {bars.map((v, i) => (
          <span
            key={lo + i}
            className={lo + i === mine ? 'track__bar track__bar--me' : 'track__bar'}
            style={{ height: `${v === 0 ? 8 : 22 + (v / max) * 78}%`, animationDelay: `${i * 0.03}s` }}
          />
        ))}
        <span className="track__me" style={{ left: `${((mine - lo + 0.5) / bars.length) * 100}%` }}>
          you
        </span>
      </div>
      <div className="track__marks">
        <span className="track__mark" style={{ left: `${trackPos(100, lo, hi)}%` }}>
          fair 100
        </span>
        <span className="track__mark track__mark--chef" style={{ left: `${trackPos(result.chef.score, lo, hi)}%` }}>
          chef {result.chef.score.toFixed(0)}
        </span>
      </div>
    </div>
  );
};


const Avatar = ({ name, src }: { name: string; src: string | null }) => {
  const [broken, setBroken] = useState(false);
  return src && !broken ? (
    <img className="avatar" src={src} alt="" onError={() => setBroken(true)} />
  ) : (
    <span className="avatar avatar--letter">{name.slice(0, 1).toUpperCase()}</span>
  );
};

const useCountdown = (until: number) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return until - now > 0 ? formatCountdown(until - now) : null;
};

/**
 * Who took what, and why: one small chip per plate in picking order, ending with yours.
 * This is where the strategy clicks ("Pep took 46% just for the pepperoni!").
 */
const Recap = ({ level, served }: { level: Level; served: ServeResult }) => {
  const piece = (id: number) => served.pieces.find((p) => p.id === id);
  return (
    <ol className={`recap recap--${served.picks.length + 1}`} aria-label="Who took what">
      {served.picks.map((pick) => {
        const guest = level.guests.find((g) => g.id === pick.guest);
        const p = piece(pick.piece);
        if (!guest || !p) return null;
        return (
          <li key={pick.guest}>
            <Face id={guest.id} size={24} mood="happy" />
            <span className="recap__why">{pickReason(guest, p).replace('!', '')}</span>
            <b>{(p.share * 100).toFixed(0)}%</b>
          </li>
        );
      })}
      <li className="recap__you">
        <YouFace size={24} />
        <span className="recap__why">fair is {(served.fairShare * 100).toFixed(0)}%</span>
        <b>{(served.yourShare * 100).toFixed(1)}%</b>
      </li>
    </ol>
  );
};

/** A rough read of the piece that would be yours, before serving (the exact size stays hidden). */
const sizeTag = (score: number): string => (score >= 112 ? 'big!' : score >= 92 ? 'about fair' : 'small');

const ResultCard = ({
  today,
  result,
  shown,
  view,
  onView,
  onRetry,
  onPeeked,
  served,
}: {
  today: TodayResponse;
  result: ResultResponse;
  /** The plates on the table right now (what the tip talks about). */
  served: ServeResult | null;
  shown: number | null;
  view: BoardView3;
  onView: (v: BoardView3) => void;
  onRetry: () => void;
  onPeeked: (r: ResultResponse) => void;
}) => {
  const [sheet, setSheet] = useState<'none' | 'comment' | 'peek' | 'flair'>('none');
  const [asUser, setAsUser] = useState(false);
  const [commented, setCommented] = useState(result.commented);
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const countdown = useCountdown(today.nextAt);
  const done = shown !== null && shown === result.score;
  const left = result.locked ? 0 : Math.max(0, result.maxTries - result.tries);
  const beatChef = result.score >= result.chef.score;
  const loggedIn = today.username !== null && !isOffline();
  const delta = result.score - 100;
  const tip = served ? coachTip(today.level, served, result.chef.score) : null;
  const showLast = result.tries > 1 && !result.improved && result.last !== result.score;
  const commentPreview = shareLine({
    dayNumber: today.level.dayNumber,
    food: today.level.food,
    foodName: FOODS[today.level.food].name,
    score: result.score,
    knives: result.cuts.length,
    tries: result.tries,
    maxTries: result.maxTries,
    streak: result.streak,
    chefScore: result.chef.score,
  });
  const [flair, setFlair] = useState(today.flair);
  const [vote, setVote] = useState(today.tomorrow.vote);
  const shares = vote ? voteShares(vote.counts) : null;

  const doVote = async (guest: GuestId) => {
    if (!vote || vote.mine) return;
    if (!loggedIn && !isOffline()) {
      showToast('Log in to vote.');
      return;
    }
    sfx.tap();
    const next = await postVote(guest);
    if (next) {
      setVote(next);
      track.interaction('vote_tomorrow');
    }
  };

  const doFlair = async (on: boolean) => {
    setBusy(true);
    const r = await postFlair(on);
    setBusy(false);
    setSheet('none');
    if (r.ok) {
      setFlair(r.flair);
      track.interaction(on ? 'flair_on' : 'flair_off');
      showToast(on ? 'Your streak now shows as flair.' : 'Streak flair is off.');
    } else showToast('Could not change flair right now.');
  };

  /** Ask Reddit (from the tap itself) whether the app may post as this player. */
  const openComment = async (e: React.MouseEvent) => {
    let granted = false;
    try {
      granted = await canRunAsUser(e.nativeEvent);
    } catch {
      granted = false;
    }
    setAsUser(granted);
    setSheet('comment');
  };

  const doComment = async () => {
    setBusy(true);
    const r = await postComment(asUser);
    setBusy(false);
    setSheet('none');
    if (r.ok) {
      setCommented(true);
      track.interaction('comment');
    }
    showToast(r.message);
  };

  const doJoin = async () => {
    const r = await postSubscribe();
    if (r.ok) {
      setJoined(true);
      track.interaction('subscribe');
      showToast(`Joined r/${today.subreddit}. See you tomorrow!`);
    } else {
      // Subscribing on the player's behalf needs app review (not allowed before the hackathon
      // ends), so fall back to the community page, where Reddit's own Join button always works.
      track.interaction('subscribe', 'community_page');
      navigateTo(`https://www.reddit.com/r/${today.subreddit}/`);
    }
  };

  const doPeek = async () => {
    setBusy(true);
    const r = await postPeek(result.date);
    setBusy(false);
    setSheet('none');
    if (!r) {
      showToast('Could not reach the chef. Try again.');
      return;
    }
    track.interaction('peek_chef');
    onPeeked(r);
  };

  const pickView = (v: BoardView3) => {
    if (v === 'chef' && !result.chef.cuts) {
      if (!loggedIn && !isOffline()) {
        showToast('Log in to see the chef’s cut.');
        return;
      }
      setSheet('peek');
      return;
    }
    onView(v);
    track.interaction(`view_${v}`);
  };

  return (
    <section className="card" aria-live="polite">
      {result.improved && result.tries > 1 && done && <span className="stamp">New best!</span>}

      <div className="views" role="tablist">
        {(
          [
            ['pieces', 'Your cut'],
            ['crowd', `Crowd · ${result.stats.players}`],
            ['chef', `Chef ${result.chef.score.toFixed(0)}`],
          ] as const
        ).map(([v, label]) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'tab tab--on' : 'tab'} onClick={() => pickView(v)}>
            {v === 'chef' && !result.chef.cuts && <LockIcon />}
            {label}
          </button>
        ))}
      </div>

      <div className="card__body">
        {view === 'pieces' && (
          <>
            <div className="score">
              <span className={`score__num ${done ? 'score__num--done' : ''}`}>{shown === null ? '···' : shown.toFixed(1)}</span>
              <div className="score__side">
                <span className="score__word">{done ? (beatChef ? 'You beat the chef!' : verdict(result.score)) : ' '}</span>
                <span className="score__sub">
                  {done && (
                    <span className={delta >= 0 ? 'chip chip--up' : 'chip chip--down'}>
                      {delta >= 0 ? '+' : '−'}
                      {Math.abs(delta).toFixed(1)} {delta >= 0 ? 'over' : 'under'} fair
                    </span>
                  )}
                  {done && showLast ? (
                    <span className="gap"> this try {result.last.toFixed(1)}, best kept</span>
                  ) : (
                    done && !beatChef && <span className="gap"> {(result.chef.score - result.score).toFixed(1)} behind the chef</span>
                  )}
                </span>
              </div>
              {result.streak > 0 &&
                (loggedIn ? (
                  <button
                    className={`streak streak--btn ${flair === 'unset' && result.streak >= 2 ? 'streak--ask' : ''}`}
                    onClick={() => setSheet('flair')}
                    aria-label={`${result.streak}-day streak. Flair options`}
                  >
                    <FlameIcon /> {result.streak}
                  </button>
                ) : (
                  <span className="streak streak--chip" aria-label={`${result.streak}-day streak`}>
                    <FlameIcon /> {result.streak}
                  </span>
                ))}
            </div>

            {served && <Recap level={today.level} served={served} />}

            {tip && done && (
              <p className="tip">
                {tip.guest ? <Face id={tip.guest} size={30} /> : <StarIcon />}
                <span>{tip.text}</span>
              </p>
            )}

          </>
        )}

        {view === 'crowd' && (
          <>
            <ScoreTrack result={result} />
            {result.stats.top.length > 0 ? (
              <ol className="board5">
                {result.stats.top.map((p, i) => (
                  <li key={`${p.name}-${i}`} className={p.name === today.username || (isOffline() && p.name === 'you') ? 'board5__me' : ''} style={{ animationDelay: `${i * 0.05}s` }}>
                    <span className="board5__rank">{i + 1}</span>
                    <Avatar name={p.name} src={p.avatar} />
                    <span className="board5__name">u/{p.name}</span>
                    <span className="board5__score">{p.score.toFixed(1)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="ate">Be the first on today’s board: scores are saved when you log in.</p>
            )}
            <p className="ate">
              {result.saved ? (
                <>
                  You are <b>#{result.rank}</b> of {result.total} · better than <b>{Math.round(result.percentile)}%</b>
                </>
              ) : isOffline() ? (
                'Local preview: no leaderboard here.'
              ) : (
                'Log in to join the leaderboard.'
              )}
            </p>
          </>
        )}

        {view === 'chef' && (
          <>
            <div className="score">
              <span className="score__num score__num--chef">{result.chef.score.toFixed(1)}</span>
              <div className="score__side">
                <span className="score__word">Chef’s best</span>
                <span className="score__sub">your best {result.score.toFixed(1)}</span>
              </div>
            </div>
            <p className="ate">
              The gold piece is the chef’s slice: <b>{((result.chef.score / 100) * (served?.fairShare ?? 0) * 100).toFixed(1)}%</b> of the{' '}
              {FOODS[today.level.food].name.toLowerCase()}.
            </p>
            <p className="tip">
              <StarIcon />
              <span>{beatChef ? 'You matched the chef. Take a bow!' : 'Compare the dashed gold cuts with yours, then come back tomorrow.'}</span>
            </p>
          </>
        )}
      </div>

      <div className="actions">
        {left > 0 && (
          <button className="btn btn--serve btn--grow btn--pulse-soft" onClick={onRetry}>
            <RetryIcon /> Try again
            <span className="btn__note">
              <TryPips used={result.tries} max={result.maxTries} />
            </span>
          </button>
        )}
        {loggedIn && result.saved ? (
          <button className={left > 0 ? 'btn btn--cream btn--grow' : 'btn btn--serve btn--grow'} disabled={commented} onClick={(e) => void openComment(e)}>
            {commented ? 'Shared ✓' : <><ChatIcon /> Share</>}
          </button>
        ) : (
          !isOffline() &&
          !loggedIn && (
            <button className="btn btn--cream btn--grow" onClick={() => showLoginPrompt()}>
              Log in to save
            </button>
          )
        )}
        {loggedIn && today.subreddit && (
          <button className="btn btn--cream btn--grow" disabled={joined} onClick={() => void doJoin()}>
            {joined ? 'Joined ✓' : <><PlusIcon /> Join</>}
          </button>
        )}
      </div>

      {vote && shares && countdown ? (
        <div className="next next--vote">
          <span>
            <b>First pick tomorrow?</b>
            <br />
            {FOODS[today.tomorrow.food].name} in {countdown}
          </span>
          {vote.options.map((g, i) => (
            <button
              key={g}
              className={`votebtn ${vote.mine === g ? 'votebtn--mine' : ''}`}
              onClick={() => void doVote(g)}
              disabled={vote.mine !== null}
              aria-label={`Vote for ${GUESTS[g].name} to pick first tomorrow`}
            >
              <Face id={g} size={24} />
              {vote.mine ? `${shares[i]}%` : GUESTS[g].name}
            </button>
          ))}
        </div>
      ) : (
        <p className="next">
          {countdown ? `Next cake in ${countdown}` : 'A fresh cake is out now!'} · {FOODS[today.tomorrow.food].name}
          <span className="next__faces">
            {today.tomorrow.guests.map((g) => (
              <Face key={g} id={g} size={20} />
            ))}
          </span>
        </p>
      )}

      {sheet === 'flair' && (
        <div className="sheet" role="dialog" aria-label="Streak flair">
          <p className="sheet__title">{flair === 'on' ? 'Your streak flair is on' : 'Show your streak as flair?'}</p>
          <p className="sheet__body">
            {flair === 'on'
              ? `Others in r/${today.subreddit ?? 'this community'} see it next to your name.`
              : `Others in r/${today.subreddit ?? 'this community'} would see “🔥 ${result.streak}-day slicer” by your name.`}
          </p>
          <div className="actions">
            <button className="btn btn--cream btn--grow" disabled={busy} onClick={() => (flair === 'on' ? void doFlair(false) : setSheet('none'))}>
              {flair === 'on' ? 'Turn it off' : 'No thanks'}
            </button>
            <button className="btn btn--serve btn--grow" disabled={busy} onClick={() => (flair === 'on' ? setSheet('none') : void doFlair(true))}>
              {flair === 'on' ? 'Keep it' : 'Show it'}
            </button>
          </div>
        </div>
      )}

      {sheet === 'comment' && (
        <div className="sheet" role="dialog" aria-label="Post a comment">
          <p className="sheet__title">{asUser ? `Comment as u/${today.username}?` : 'Share your score in the comments?'}</p>
          <p className="sheet__preview">{asUser ? commentPreview : `u/${today.username} · ${commentPreview}`}</p>
          {!asUser && <p className="sheet__note">Posted by the Last Slice app, with your username.</p>}
          <div className="actions">
            <button className="btn btn--cream btn--grow" onClick={() => setSheet('none')}>
              Cancel
            </button>
            <button className="btn btn--serve btn--grow" disabled={busy} onClick={() => void doComment()}>
              {busy ? '…' : 'Post it'}
            </button>
          </div>
        </div>
      )}

      {sheet === 'peek' && (
        <div className="sheet sheet--warn" role="dialog" aria-label="Peek at the chef's cut">
          <p className="sheet__title">Peek at the chef’s cut?</p>
          <p className="sheet__body">
            Your best, <b>{result.score.toFixed(1)}</b>, becomes final.
            {left > 0 && (
              <>
                {' '}
                You give up your <b>{left} {left === 1 ? 'try' : 'tries'}</b> left today.
              </>
            )}
          </p>
          <div className="actions">
            <button className="btn btn--serve btn--grow" onClick={() => setSheet('none')}>
              Keep trying
            </button>
            <button className="btn btn--cream btn--grow" disabled={busy} onClick={() => void doPeek()}>
              {busy ? '…' : 'Peek'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

const seatMap = (s: ServeResult | null): ReadonlyMap<number, Seat> => {
  const m = new Map<number, Seat>();
  if (!s) return m;
  for (const p of s.picks) m.set(p.piece, p.guest);
  m.set(s.yours, 'you');
  return m;
};

const chefPiece = (level: Level, cuts: readonly Cut[] | null): number | null =>
  cuts ? (serve(replay(level, cuts))?.yours ?? null) : null;

const Game = ({ today }: { today: TodayResponse }) => {
  const level = today.level;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<BoardView | null>(null);
  const already = today.played;
  const gameRef = useRef<GameState>(already ? replay(level, already.cuts) : newGame(level));
  const phaseRef = useRef<Phase>(already ? 'result' : 'play');
  const timers = useRef<number[]>([]);
  const seatEls = useRef(new Map<number, HTMLDivElement>());

  const [game, setGame] = useState(gameRef.current);
  const [phase, setPhase] = useState<Phase>(phaseRef.current);
  const [served, setServed] = useState<ServeResult | null>(() => (already ? serve(gameRef.current) : null));
  const [seats, setSeats] = useState<ReadonlyMap<number, Seat>>(() => seatMap(already ? serve(gameRef.current) : null));
  const [picked, setPicked] = useState(already ? level.guests.length + 1 : 0);
  const [result, setResult] = useState<ResultResponse | null>(already);
  const [shown, setShown] = useState<number | null>(already ? already.score : null);
  const [view, setView] = useState<BoardView3>('pieces');
  const [muted, setMutedState] = useState(isMuted());
  const [nudge, setNudge] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [party, setParty] = useState(0);
  const [talk, setTalk] = useState(true);
  /** Guest card in the spotlight (being introduced or tapped), or null. */
  const [spot, setSpot] = useState<number | null>(null);
  /** A short-lived explanation, e.g. why Serve is not ready. */
  const [flash, setFlash] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const introTimers = useRef<number[]>([]);
  const spotTimer = useRef(0);
  const flashTimer = useRef(0);

  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const stopIntro = useCallback(() => {
    introTimers.current.forEach((id) => window.clearTimeout(id));
    introTimers.current = [];
  }, []);

  // Meet today's guests: on a first try each card takes a short bow with its one-line rule.
  // It never blocks: touching the cake or a card ends it.
  useEffect(() => {
    if (already) return;
    const n = level.guests.length;
    for (let i = 0; i <= n; i++) {
      introTimers.current.push(
        window.setTimeout(
          () => {
            setSpot(i);
            sfx.voice(i);
          },
          2000 + i * 1700
        )
      );
    }
    introTimers.current.push(window.setTimeout(() => setSpot(null), 2000 + (n + 1) * 1700));
    return stopIntro;
  }, [already, level, stopIntro]);

  const onGuestTap = (index: number) => {
    stopIntro();
    window.clearTimeout(spotTimer.current);
    setSpot(index);
    sfx.voice(index);
    track.interaction('guest_rule');
    spotTimer.current = window.setTimeout(() => setSpot(null), 2800);
  };

  const say = (text: string) => {
    window.clearTimeout(flashTimer.current);
    setFlash(text);
    sfx.warn();
    flashTimer.current = window.setTimeout(() => setFlash(null), 2400);
  };

  const commit = (next: GameState) => {
    gameRef.current = next;
    setGame(next);
  };

  const onSwipe = useCallback(
    (a: Pt, b: Pt) => {
      if (phaseRef.current !== 'play') return;
      stopIntro();
      setSpot(null);
      setFlash(null);
      const r = applyCut(gameRef.current, a, b);
      if (r.kind === 'cut') {
        commit(r.state);
        viewRef.current?.setGame(r.state, { a, b, splits: r.splits });
        sfx.slice();
        track.cut(Math.min(0.9, ((r.state.pieces.length - 1) / (plates(level) - 1)) * 0.9));
      } else if (r.kind === 'noCuts') {
        sfx.thud();
        setNudge((n) => n + 1);
      }
    },
    [level, stopIntro]
  );

  const onLayout = useCallback((positions: ReadonlyMap<number, Pt>) => {
    for (const [id, el] of seatEls.current) {
      const p = positions.get(id);
      if (p) el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = new BoardView(canvas, gameRef.current, onSwipe, onLayout);
    viewRef.current = view;
    if (already) {
      view.stopHint();
      view.setInteractive(false);
      view.reveal();
      view.setHighlight(serve(gameRef.current)?.yours ?? null);
      view.setCrowd(already.crowd);
      if (already.chef.cuts) view.setChef(already.chef.cuts, chefPiece(level, already.chef.cuts));
      setTalk(false);
    }
    track.ready();
    const pending = timers.current;
    return () => {
      view.destroy();
      viewRef.current = null;
      pending.forEach((id) => window.clearTimeout(id));
    };
  }, [onSwipe, onLayout, already, level]);

  useEffect(() => {
    viewRef.current?.setView(view);
  }, [view]);

  const onUndo = () => {
    if (phaseRef.current !== 'play' || !canUndo(gameRef.current)) return;
    const next = undo(gameRef.current);
    commit(next);
    viewRef.current?.setGame(next);
    sfx.undo();
    track.interaction('undo');
  };

  const countUp = (score: number) => {
    const start = performance.now();
    let lastTick = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1000);
      setShown(t >= 1 ? score : Math.round(score * (1 - Math.pow(1 - t, 3)) * 10) / 10);
      if (now - lastTick > 70 && t < 1) {
        lastTick = now;
        sfx.tick();
      }
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  /** Shows a result: plays the count-up and, for a great or new-best try, a little party. */
  const land = (r: ResultResponse) => {
    setResult(r);
    viewRef.current?.setCrowd(r.crowd);
    if (r.chef.cuts) viewRef.current?.setChef(r.chef.cuts, chefPiece(level, r.chef.cuts));
    phaseRef.current = 'result';
    setPhase('result');
    sfx.fanfare(r.last);
    countUp(r.score);
    // Confetti for a fair-or-better try; a chime (and the stamp) for any new best.
    later(1050, () => {
      if (r.last >= 100 && (r.improved || r.tries === 1)) setParty((n) => n + 1);
      if (r.improved && r.tries > 1) sfx.best();
    });
  };

  const onServe = () => {
    const current = gameRef.current;
    if (phaseRef.current !== 'play') return;
    if (!canServe(current)) {
      // Not ready: say exactly what is missing instead of a dead button.
      const have = current.pieces.length;
      const want = plates(level);
      if (have > want) say(`Too many pieces: ${have}. You need ${want}. Undo one.`);
      else if (have < want) say(`Make ${want} pieces first. You have ${have}.`);
      else say('One piece is a crumb. Undo and cut it bigger.');
      return;
    }
    const s = serve(current);
    if (!s) return;
    stopIntro();
    setSpot(null);
    setFlash(null);
    phaseRef.current = 'serving';
    setPhase('serving');
    setServed(s);
    setTalk(true);
    sfx.serve();
    const view = viewRef.current;
    view?.setInteractive(false);
    view?.setHighlight(null);
    view?.reveal();

    const request = postServe(level, current.cuts);

    s.picks.forEach((p, i) => {
      later(PICK_START_MS + i * PICK_STEP_MS, () => {
        setSeats((m) => new Map(m).set(p.piece, p.guest));
        setPicked(i + 1);
        sfx.voice(i);
      });
    });
    const youAt = PICK_START_MS + s.picks.length * PICK_STEP_MS;
    later(youAt, () => {
      setSeats((m) => new Map(m).set(s.yours, 'you'));
      setPicked(s.picks.length + 1);
      view?.setHighlight(s.yours);
      sfx.pop(s.picks.length + 1);
    });
    later(youAt + 700, () => {
      void request.then((outcome) => {
        if (outcome.kind === 'error') {
          setError(outcome.message);
          return;
        }
        const r = outcome.result;
        if (outcome.kind === 'already') {
          // No tries left (another device used them): show the best one.
          commit(replay(level, r.cuts));
          viewRef.current?.reset(gameRef.current);
          viewRef.current?.setInteractive(false);
          viewRef.current?.reveal();
          const again = serve(gameRef.current);
          setServed(again);
          setSeats(seatMap(again));
          viewRef.current?.setHighlight(again?.yours ?? null);
          showToast('No tries left today. Here is your best.');
        }
        land(r);
      });
    });
  };

  const onRetry = () => {
    if (!result || result.locked || result.tries >= result.maxTries) return;
    track.interaction('retry', `try_${result.tries + 1}`);
    setView('pieces');
    setSeats(new Map());
    setTalk(false);
    const lastCuts = gameRef.current.cuts;
    viewRef.current?.gather();
    sfx.whoosh();
    later(380, () => {
      const fresh = newGame(level);
      commit(fresh);
      viewRef.current?.fresh(fresh);
      // The cut you just made stays as faint dotted lines, so you can see what to change.
      viewRef.current?.setGhost(lastCuts);
      setServed(null);
      setPicked(0);
      setShown(null);
      phaseRef.current = 'play';
      setPhase('play');
    });
  };

  const onPeeked = (r: ResultResponse) => {
    // Show the best try next to the chef's plan.
    commit(replay(level, r.cuts));
    viewRef.current?.reset(gameRef.current);
    viewRef.current?.setInteractive(false);
    viewRef.current?.reveal();
    const best = serve(gameRef.current);
    setServed(best);
    setSeats(seatMap(best));
    setTalk(false);
    viewRef.current?.setHighlight(best?.yours ?? null);
    setResult(r);
    if (r.chef.cuts) viewRef.current?.setChef(r.chef.cuts, chefPiece(level, r.chef.cuts));
    setView('chef');
  };

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) unlockAudio();
  };

  const left = cutsLeft(game);
  const need = plates(level);
  const tooSmall = game.pieces.length > 1 && crumbs(game).length > 0;
  const ready = canServe(game);
  /** Every knife used and still short of plates: only Undo helps, so say so. */
  const stuck = left === 0 && game.pieces.length < need;
  const triesUsed = result?.tries ?? 0;
  const have = game.pieces.length;
  const warn = tooSmall || stuck || have > need;
  /** Once every plate has a piece, show who would take what before the player commits. */
  const preview = useMemo(() => (phase === 'play' && ready ? serve(game) : null), [phase, ready, game]);

  // The hint line always says the next thing to do, in one line.
  const line =
    phase === 'serving'
      ? 'Guests are choosing…'
      : phase !== 'play'
        ? null
        : flash
          ? flash
          : spot !== null
            ? spotLine(level, spot)
            : have > need
              ? `Too many pieces: you need ${need}. Undo one.`
              : tooSmall
                ? 'Too small! Every plate needs a real slice.'
                : stuck
                  ? 'Out of knives! Undo, then cross your cuts.'
                  : ready
                    ? 'They’ll pick like this. Serve, or undo to adjust.'
                    : have > 1
                      ? `${need - have} more ${need - have === 1 ? 'piece' : 'pieces'} to go.`
                      : triesUsed > 0 && result
                        ? `Try ${triesUsed + 1} of ${result.maxTries}: beat your ${result.score.toFixed(1)}!`
                        : `Swipe to cut. Make ${need} pieces, one per plate.`;

  // Light up the piece that would be yours, and chime when the table is ready.
  const yoursNow = preview?.yours ?? null;
  useEffect(() => {
    if (phaseRef.current !== 'play') return;
    viewRef.current?.setHighlight(yoursNow);
    if (yoursNow !== null) sfx.ready();
  }, [yoursNow]);
  useEffect(() => {
    if (warn && phaseRef.current === 'play') sfx.warn();
  }, [warn]);

  const shownSeats = phase === 'play' ? seatMap(preview) : seats;
  const reasonFor = (pieceId: number, seat: Seat): string => {
    const piece = served?.pieces.find((p) => p.id === pieceId);
    if (seat === 'you') return youLine(((piece?.share ?? 0) / (1 / need)) * 100);
    const guest = level.guests.find((g) => g.id === seat);
    return guest && piece ? pickReason(guest, piece) : '';
  };

  return (
    <div className={`app app--${phase}`} onPointerDown={unlockAudio}>
      <Header
        today={today}
        muted={muted}
        onMute={toggleSound}
        onHelp={() => {
          stopIntro();
          setHelp(true);
          sfx.tap();
          track.interaction('help');
        }}
      />
      {phase !== 'result' && (
        <GuestBar level={level} picked={picked} current={phase === 'serving' ? picked : (spot ?? -1)} onTap={onGuestTap} />
      )}
      {line && (
        <p key={line} className={warn || flash ? 'goal goal--warn' : spot !== null ? 'goal goal--spot' : ready && phase === 'play' ? 'goal goal--ready' : 'goal'}>
          {line}
        </p>
      )}

      <main className="board">
        <canvas ref={canvasRef} />
        <div className={`seats seats--${view} ${phase === 'play' ? 'seats--ghost' : ''}`} aria-hidden="true">
          {[...shownSeats].map(([pieceId, seat]) => (
            <div
              key={`${phase === 'play' ? 'g' : 's'}${pieceId}`}
              className={`seat ${seat === 'you' ? 'seat--you' : ''}`}
              ref={(el) => {
                if (el) seatEls.current.set(pieceId, el);
                else seatEls.current.delete(pieceId);
              }}
            >
              <div className="seat__pop">
                {talk && phase !== 'play' && <span className="bubble">{reasonFor(pieceId, seat)}</span>}
                {seat === 'you' ? <YouFace size={40} /> : <Face id={seat} size={40} mood={phase === 'play' ? 'idle' : 'eating'} />}
                {seat === 'you' && phase === 'play' && preview && <span className="seat__tag">{sizeTag(preview.score)}</span>}
                {served && phase !== 'play' && (
                  <span className="seat__pct">{((served.pieces.find((p) => p.id === pieceId)?.share ?? 0) * 100).toFixed(1)}%</span>
                )}
              </div>
            </div>
          ))}
        </div>
        {help && <HelpSheet level={level} onClose={() => setHelp(false)} />}
        {party > 0 && <Confetti key={party} />}
        {error && (
          <div className="sheet sheet--error" role="alert">
            <p className="sheet__title">{error}</p>
            <button className="btn btn--serve" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        )}
      </main>

      {phase === 'result' && result ? (
        <ResultCard today={today} result={result} served={served} shown={shown} view={view} onView={setView} onRetry={onRetry} onPeeked={onPeeked} />
      ) : (
        <footer className="bar">
          <div className="status">
            <div className="pips" key={nudge} data-nudge={nudge > 0} aria-label={`${left} cuts left`}>
              {Array.from({ length: level.maxCuts }, (_, i) => (
                <KnifeIcon key={i} used={i >= left} />
              ))}
            </div>
            <div
              key={game.pieces.length}
              className={ready ? 'count count--ready' : warn ? 'count count--warn' : 'count'}
              aria-label={`${game.pieces.length} of ${need} pieces`}
            >
              <span className="count__label">pieces</span> {game.pieces.length}/{need}
            </div>
          </div>
          <button className={stuck && phase === 'play' ? 'btn btn--round btn--pulse-soft' : 'btn btn--round'} onClick={onUndo} disabled={!canUndo(game) || phase !== 'play'} aria-label="Undo">
            <UndoIcon />
          </button>
          {/* Never a dead button: tapping it early explains what is missing. */}
          <button
            className={ready && phase === 'play' ? 'btn btn--serve btn--pulse' : 'btn btn--serve btn--off'}
            onClick={onServe}
            aria-disabled={!ready || phase !== 'play'}
            disabled={phase !== 'play'}
          >
            Serve
          </button>
        </footer>
      )}
    </div>
  );
};

const Loading = () => (
  <div className="loading">
    <div className="loading__knife" />
    <p>Warming the oven…</p>
  </div>
);

const App = () => {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const load = () => {
    setFailed(false);
    fetchToday().then(setToday, () => setFailed(true));
  };
  useEffect(load, []);
  const key = useMemo(() => (today ? `${today.level.id}-${today.played ? 'p' : 'n'}` : 'loading'), [today]);
  if (failed)
    return (
      <div className="loading" role="alert">
        <p>The oven won’t light. Check your connection.</p>
        <button className="btn btn--serve" onClick={load}>
          Try again
        </button>
      </div>
    );
  if (!today) return <Loading />;
  return <Game key={key} today={today} />;
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
