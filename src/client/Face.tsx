import type { GuestId, Taste, ToppingKind } from '../shared/level';

const INK = '#3b2110';

type Look = {
  skin: string;
  hair: string;
  /** Extra drawing on top of the head (hair, hats, ears). */
  top: (mood: Mood) => React.ReactNode;
  /** Glasses, freckles, moustache… */
  extra?: () => React.ReactNode;
};

export type Mood = 'idle' | 'happy' | 'eating';

const eyes = (mood: Mood) =>
  mood === 'happy' ? (
    <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round">
      <path d="M22 33 q4 -5 8 0" />
      <path d="M34 33 q4 -5 8 0" />
    </g>
  ) : (
    <g fill={INK} className="eyes">
      <ellipse cx="26" cy="32" rx="2.8" ry="3.4" />
      <ellipse cx="38" cy="32" rx="2.8" ry="3.4" />
      <circle cx="27" cy="31" r="1" fill="#fff" />
      <circle cx="39" cy="31" r="1" fill="#fff" />
    </g>
  );

const mouth = (mood: Mood) =>
  mood === 'eating' ? (
    <ellipse cx="32" cy="45" rx="5" ry="4.5" fill="#8a2a2a" stroke={INK} strokeWidth="2.6" />
  ) : mood === 'happy' ? (
    <path d="M24 41 q8 9 16 0 z" fill="#8a2a2a" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
  ) : (
    <path d="M26 43 q6 4 12 0" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" />
  );

const LOOKS: Record<GuestId, Look> = {
  bo: {
    skin: '#e9a877',
    hair: '#4a2b1a',
    top: () => (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M12 26 q2 -16 20 -17 q18 1 20 17 q-8 -6 -20 -6 q-12 0 -20 6z" fill="#e5484d" />
        <circle cx="32" cy="8" r="4" fill="#fff4dc" />
      </g>
    ),
    extra: () => <path d="M22 40 q5 -4 10 0 q5 -4 10 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />,
  },
  dot: {
    skin: '#f6c9a8',
    hair: '#2d1b12',
    top: () => (
      <g stroke={INK} strokeWidth="3">
        <circle cx="32" cy="9" r="7" fill="#2d1b12" />
        <path d="M13 30 q1 -17 19 -18 q18 1 19 18 q-6 -9 -19 -9 q-13 0 -19 9z" fill="#2d1b12" />
      </g>
    ),
    extra: () => (
      <g fill="none" stroke={INK} strokeWidth="2.2">
        <circle cx="26" cy="32" r="6" />
        <circle cx="38" cy="32" r="6" />
        <path d="M32 32 h0.1" />
      </g>
    ),
  },
  gran: {
    skin: '#f1c6a4',
    hair: '#d8d8de',
    top: () => (
      <g fill="#e4e4ea" stroke={INK} strokeWidth="2.6">
        <circle cx="16" cy="22" r="7" />
        <circle cx="24" cy="15" r="7" />
        <circle cx="33" cy="12" r="7" />
        <circle cx="42" cy="15" r="7" />
        <circle cx="49" cy="22" r="7" />
      </g>
    ),
    extra: () => (
      <g fill="none" stroke={INK} strokeWidth="2.2">
        <rect x="19.5" y="27.5" width="12" height="9" rx="3" />
        <rect x="32.5" y="27.5" width="12" height="9" rx="3" />
      </g>
    ),
  },
  kiki: {
    skin: '#c98d64',
    hair: '#1f1310',
    top: () => (
      <g stroke={INK} strokeWidth="3">
        <path d="M13 30 q1 -18 19 -19 q18 1 19 19 q-4 -10 -19 -11 q-15 1 -19 11z" fill="#1f1310" />
        <circle cx="9" cy="24" r="6" fill="#1f1310" />
        <circle cx="55" cy="24" r="6" fill="#1f1310" />
        <circle cx="12" cy="18" r="3.4" fill="#d81e35" strokeWidth="2" />
        <circle cx="52" cy="18" r="3.4" fill="#d81e35" strokeWidth="2" />
      </g>
    ),
    extra: () => (
      <g fill="#8a4f2e" opacity="0.7">
        <circle cx="21" cy="38" r="1" />
        <circle cx="24" cy="40" r="1" />
        <circle cx="40" cy="40" r="1" />
        <circle cx="43" cy="38" r="1" />
      </g>
    ),
  },
  nell: {
    skin: '#f3c39c',
    hair: '#8a4a1f',
    top: () => (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M12 32 q0 -20 20 -21 q20 1 20 21 q-5 -12 -20 -12 q-15 0 -20 12z" fill="#8a4a1f" />
        <path d="M40 6 q8 0 9 7 q-9 2 -14 -2 q1 -5 5 -5z" fill="#c48d52" />
        <path d="M37 11 q6 6 13 2" fill="none" />
      </g>
    ),
  },
  nate: {
    skin: '#a46b45',
    hair: '#1b120d',
    top: () => (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M11 25 q3 -17 21 -17 q18 0 21 17 z" fill="#3d7ec9" />
        <path d="M44 23 h16 q0 4 -6 5 h-12z" fill="#3d7ec9" />
      </g>
    ),
    extra: () => (
      <g stroke={INK} strokeWidth="3" strokeLinecap="round">
        <path d="M21 25 l9 2" />
        <path d="M43 25 l-9 2" />
      </g>
    ),
  },
  pep: {
    skin: '#e8b48c',
    hair: '#2b1a10',
    top: () => (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M12 26 q2 -16 20 -16 q18 0 20 16 z" fill="#d6363b" />
        <circle cx="22" cy="18" r="2" fill="#fff4dc" strokeWidth="0" />
        <circle cx="36" cy="15" r="2" fill="#fff4dc" strokeWidth="0" />
        <circle cx="44" cy="21" r="2" fill="#fff4dc" strokeWidth="0" />
      </g>
    ),
    extra: () => (
      <path d="M32 40 q-6 -3 -12 1 q-3 -4 2 -5 q5 -1 10 3 q5 -4 10 -3 q5 1 2 5 q-6 -4 -12 -1z" fill={INK} />
    ),
  },
  ollie: {
    skin: '#f0c2a0',
    hair: '#c97a2b',
    top: () => (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M13 29 q1 -18 19 -18 q18 0 19 18 q-6 -8 -19 -8 q-13 0 -19 8z" fill="#c97a2b" />
        <path d="M16 15 q16 -16 32 0 l2 4 h-36z" fill="#4c8b3b" />
      </g>
    ),
    extra: () => <path d="M37 25 l7 -3" stroke={INK} strokeWidth="3" strokeLinecap="round" />,
  },
  sid: {
    skin: '#d9a07a',
    hair: '#f2c84b',
    top: () => (
      <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round" fill="#f2c84b">
        <path d="M13 28 l2 -14 l6 7 l4 -13 l6 10 l5 -12 l4 12 l7 -8 l2 13 l3 6 q-9 -7 -20 -7 q-12 0 -21 7z" />
      </g>
    ),
    extra: () => (
      <g stroke={INK} strokeWidth="2.2">
        <path d="M18 22 h28" />
        <rect x="18" y="19" width="11" height="6" rx="2" fill={INK} />
        <rect x="35" y="19" width="11" height="6" rx="2" fill={INK} />
      </g>
    ),
  },
  sam: {
    skin: '#bfb7ad',
    hair: '#bfb7ad',
    top: () => (
      <g stroke={INK} strokeWidth="3">
        <circle cx="13" cy="16" r="10" fill="#bfb7ad" />
        <circle cx="13" cy="16" r="5.5" fill="#f2a6b2" strokeWidth="0" />
        <circle cx="51" cy="16" r="10" fill="#bfb7ad" />
        <circle cx="51" cy="16" r="5.5" fill="#f2a6b2" strokeWidth="0" />
      </g>
    ),
    extra: () => (
      <g stroke={INK} strokeWidth="1.6" strokeLinecap="round">
        <circle cx="32" cy="38" r="3" fill="#f2a6b2" strokeWidth="2" />
        <path d="M22 39 l-9 -2 M22 42 l-9 2 M42 39 l9 -2 M42 42 l9 2" />
      </g>
    ),
  },
};

export const Face = ({ id, mood = 'idle', size = 44 }: { id: GuestId; mood?: Mood; size?: number }) => {
  const look = LOOKS[id];
  return (
    <svg className="face" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="32" cy="61" rx="18" ry="3" fill="rgba(59,33,16,0.18)" />
      <circle cx="32" cy="35" r="21" fill={look.skin} stroke={INK} strokeWidth="3.2" />
      <circle cx="19" cy="41" r="4" fill="#ff8c8c" opacity="0.45" />
      <circle cx="45" cy="41" r="4" fill="#ff8c8c" opacity="0.45" />
      {look.top(mood)}
      {eyes(mood)}
      {mouth(mood)}
      {look.extra?.()}
    </svg>
  );
};

/** You: a plate with a fork. */
export const YouFace = ({ size = 44 }: { size?: number }) => (
  <svg className="face" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="34" r="22" fill="#fff4dc" stroke={INK} strokeWidth="3.2" />
    <circle cx="32" cy="34" r="14" fill="none" stroke="#6c9bd2" strokeWidth="2.6" />
    <path d="M14 6 v14 M10 6 v9 q0 5 4 5 q4 0 4 -5 v-9 M14 20 v36" stroke={INK} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <text x="32" y="40" textAnchor="middle" fontFamily="Lilita One, sans-serif" fontSize="15" fill={INK}>
      YOU
    </text>
  </svg>
);

// ───────────────────────── topping icons for the taste chips ─────────────────────────

export const ToppingIcon = ({ kind, size = 16 }: { kind: ToppingKind; size?: number }) => {
  const s = { width: size, height: size, viewBox: '-12 -12 24 24', 'aria-hidden': true } as const;
  switch (kind) {
    case 'cherry':
      return (
        <svg {...s}>
          <path d="M1 -6 q3 -6 8 -6" stroke="#5f8f2f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="2" r="7.5" fill="#d81e35" stroke={INK} strokeWidth="2.2" />
          <ellipse cx="-3" cy="-1" rx="2.2" ry="1.4" fill="#fff" opacity="0.85" />
        </svg>
      );
    case 'almond':
      return (
        <svg {...s}>
          <path d="M0 -10 C7 -6 7 6 0 10 C-7 6 -7 -6 0 -10Z" fill="#e2b07a" stroke={INK} strokeWidth="2.2" />
        </svg>
      );
    case 'pepperoni':
      return (
        <svg {...s}>
          <circle r="9.5" fill="#c93a2b" stroke={INK} strokeWidth="2.2" />
          <circle cx="-3" cy="-2" r="1.5" fill="#ffd2b4" />
          <circle cx="3" cy="3" r="1.5" fill="#ffd2b4" />
        </svg>
      );
    case 'olive':
      return (
        <svg {...s}>
          <circle r="8" fill="#2c2a2e" stroke={INK} strokeWidth="2.2" />
          <circle r="3" fill="#fff4dc" stroke={INK} strokeWidth="1.6" />
        </svg>
      );
    case 'seed':
      return (
        <svg {...s}>
          <path d="M0 -8 C5 -3 5 5 0 7 C-5 5 -5 -3 0 -8Z" fill="#1f1612" stroke={INK} strokeWidth="1.8" />
        </svg>
      );
    case 'hole':
      return (
        <svg {...s}>
          <rect x="-11" y="-11" width="22" height="22" rx="5" fill="#ffd95a" stroke={INK} strokeWidth="2" />
          <ellipse cx="0" cy="0" rx="6" ry="5" fill="#b97814" stroke={INK} strokeWidth="1.6" />
        </svg>
      );
  }
};

const SizeIcon = ({ big, size = 16 }: { big: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden="true">
    <path
      d={big ? 'M-10 8 L10 8 L0 -10 Z' : 'M-4 8 L4 8 L0 -1 Z'}
      fill="#f2b83d"
      stroke={INK}
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
  </svg>
);

const CrustIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden="true">
    <path d="M-10 8 L10 8 L0 -10 Z" fill="#f2b83d" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M-10 8 L10 8" stroke="#a8641e" strokeWidth="5" strokeLinecap="round" />
  </svg>
);

/** The taste chip: an icon and one word. */
export const TasteChip = ({ taste }: { taste: Taste }) => {
  switch (taste.type) {
    case 'biggest':
      return (
        <span className="taste">
          <SizeIcon big /> Biggest
        </span>
      );
    case 'smallest':
      return (
        <span className="taste">
          <SizeIcon big={false} /> Smallest
        </span>
      );
    case 'crust':
      return (
        <span className="taste">
          <CrustIcon /> Crust
        </span>
      );
    case 'most':
      return (
        <span className="taste">
          Most <ToppingIcon kind={taste.kind} />
        </span>
      );
    case 'least':
      return (
        <span className="taste taste--least">
          Fewest <ToppingIcon kind={taste.kind} />
        </span>
      );
  }
};

export const GUEST_EMOJI: Record<GuestId, string> = {
  bo: '😋',
  dot: '🤏',
  gran: '👵',
  kiki: '🍒',
  nell: '🥜',
  nate: '🙅',
  pep: '🍕',
  ollie: '🫒',
  sid: '🍉',
  sam: '🐭',
};

/** What each guest says as they grab their piece. */
export const GUEST_LINE: Record<GuestId, string> = {
  bo: 'Mine!',
  dot: 'Just a nibble',
  gran: 'Crusty!',
  kiki: 'Cherries!',
  nell: 'Nuts!',
  nate: 'No nuts, yay',
  pep: 'Pepperoni!',
  ollie: 'No olives!',
  sid: 'Seedless!',
  sam: 'Holey cheese!',
};

export const youLine = (score: number): string =>
  score >= 125 ? 'Ha! The best bit!' : score >= 104 ? 'More for me!' : score >= 97 ? 'Fair and square' : score >= 80 ? 'Hey, that’s small…' : 'Crumbs?!';
