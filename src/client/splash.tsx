import './base.css';
import './splash.css';

import { navigateTo, requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TABLE_GOAL, tableMeter, type TodayResponse } from '../shared/api';
import { formatDay } from '../shared/dates';
import { FOODS } from '../shared/level';
import { fetchToday } from './api';
import { paintPreview } from './board';
import { Face, TasteChip, ToppingIcon } from './Face';
import { FlameIcon } from './icons';

/** Who made the game (shown as attribution on the start screen). */
const AUTHOR = 'Own_Telephone7128';

/**
 * The inline post in the feed: name, one-line goal, date, day number, streak, Play.
 * Only taps here. No gesture handlers, no scroll locking: the feed must scroll past freely.
 */
const Splash = () => {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const load = () => {
    setFailed(false);
    fetchToday().then(setToday, () => setFailed(true));
  };
  useEffect(load, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = boxRef.current;
    if (!today || !canvas || !box) return;
    const draw = () => {
      const r = box.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) paintPreview(canvas, today.level, r.width, r.height);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(box);
    void document.fonts?.ready.then(draw);
    return () => ro.disconnect();
  }, [today]);

  const play = (e: React.MouseEvent) => {
    try {
      requestExpandedMode(e.nativeEvent, 'game');
    } catch {
      // Outside Reddit (local preview): open the game page directly.
      window.location.href = `game.html${window.location.search}`;
    }
  };

  const level = today?.level;
  const table = today ? tableMeter(today.histogram) : null;
  const goal = Math.round(TABLE_GOAL * 100);
  const me = today?.me ?? null;
  const played = today?.played ?? null;

  return (
    <div className="splash">
      <div className="splash__head">
        <h1 className="wordmark wordmark--big">
          Last <span>Slice</span>
          {today?.bonus && (
            <span className="cherrytop" title="Yesterday's table reached its goal: a cherry on top">
              <ToppingIcon kind="cherry" size={26} />
            </span>
          )}
        </h1>
        {level && (
          <div className="splash__chips">
            <span className="daychip">
              #{level.dayNumber} · {formatDay(level.date)}
            </span>
            <span className="daychip">4 tries · best counts</span>
            {today && today.streak > 0 && <span className="daychip daychip--streak"><FlameIcon size={16} /> {today.streak}</span>}
          </div>
        )}
      </div>

      <div className="splash__food" ref={boxRef}>
        <canvas ref={canvasRef} aria-label={level ? `Today: ${FOODS[level.food].name}` : 'Loading'} />
      </div>

      {level && (
        <ol className="splash__guests" aria-label="Today's guests, in picking order">
          {level.guests.map((g) => (
            <li key={g.id}>
              <Face id={g.id} size={34} />
              <TasteChip taste={g.taste} />
            </li>
          ))}
        </ol>
      )}

      <p className="splash__goal">
        {level ? `Cut ${level.guests.length + 1} pieces. They pick first. You get the last.` : 'Cut it. They pick first. You get the last.'}
      </p>

      {table && table.plates > 0 && (
        <div className="table" aria-label={`Today's table: ${table.plates} plates, ${table.percent}% fair or better, goal ${goal}%`}>
          <span className="table__bar">
            <span className="table__fill" style={{ width: `${Math.min(100, table.percent)}%` }} />
            <span className="table__goal" style={{ left: `${goal}%` }} />
          </span>
          <span className="table__text">
            <b>{table.plates}</b> {table.plates === 1 ? 'plate' : 'plates'} · <b>{table.percent}%</b> fair or better · goal {goal}%
          </span>
        </div>
      )}

      <div className="splash__cta">
        <button className="btn btn--serve btn--play" onClick={failed ? load : play} disabled={!today && !failed}>
          {failed
            ? 'Oven jammed · Try again'
            : played
            ? played.locked || played.tries >= played.maxTries
              ? `Your score ${played.score.toFixed(1)} · See plates`
              : `Best ${played.score.toFixed(1)} · ${played.maxTries - played.tries} ${played.maxTries - played.tries === 1 ? 'try' : 'tries'} left`
              : today?.isToday === false
                ? 'Play this archive cake'
                : 'Cut the cake'}
        </button>
        {today?.todayUrl && (
          <button className="splash__today" onClick={() => navigateTo(today.todayUrl ?? '')}>
            Today’s cake is out. Play it →
          </button>
        )}
        {me && me.played > 0 && (
          <span className="splash__count">
            You: <b>{me.played}</b> played · avg <b>{me.average.toFixed(0)}</b> · best <b>{me.best.toFixed(0)}</b>
          </span>
        )}
        <span className="splash__count">
          {today?.votedFirst ? `The table voted ${today.votedFirst} first · ` : ''}a daily game by u/{AUTHOR}
        </span>
      </div>
    </div>
  );
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
