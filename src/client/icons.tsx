const INK = '#3b2110';

export const KnifeIcon = ({ used }: { used: boolean }) => (
  <svg className={used ? 'pip pip--used' : 'pip'} viewBox="0 0 20 44" aria-hidden="true">
    <path d="M10 42 Q17 28 15 14 L7 14 Z" fill="#eef2f6" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
    <rect x="5.5" y="2" width="11" height="13" rx="4" fill="#e5484d" stroke={INK} strokeWidth="2.4" />
  </svg>
);

export const SoundIcon = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 9.5h4l5-4v13l-5-4H4z" fill="#fff4dc" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
    {off ? (
      <path d="M16.5 9.5l5 5m0-5l-5 5" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    ) : (
      <path d="M16.5 8.5c1.6 1.8 1.6 5.2 0 7" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
    )}
  </svg>
);

export const UndoIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M9 6L4.5 10.5 9 15M5 10.5h9a5 5 0 0 1 0 10h-3"
      fill="none"
      stroke={INK}
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const HelpIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path
      d="M8.2 9a4 4 0 1 1 6 3.4c-1.3.8-2.2 1.5-2.2 3.1"
      fill="none"
      stroke={INK}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="19.6" r="1.9" fill={INK} />
  </svg>
);

// ───────────── small hand-inked icons (same line weight and palette as the food) ─────────────

const Svg = ({ children, size = 20 }: { children: React.ReactNode; size?: number }) => (
  <svg className="ico" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
);

const line = { fill: 'none', stroke: INK, strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const StarIcon = ({ size = 24 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z" fill="#ffd35a" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
  </Svg>
);

export const FlameIcon = ({ size = 18 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M12 2.5c1 4-4.5 5.8-4.5 11a4.6 4.6 0 0 0 9.2 0c0-2-1-3.2-1.6-4.6-.9 1.3-1.6 1.7-2.2 1.8.6-2.9.3-5.9-.9-8.2z" fill="#f2793d" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M12 13.2c-1.2 1.2-1.7 2.2-1.7 3.2a1.8 1.8 0 0 0 3.6 0c0-1.1-.8-2-1.9-3.2z" fill="#ffd35a" />
  </Svg>
);

export const RetryIcon = ({ size = 22 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M19 12a7 7 0 1 1-2.2-5.1" {...line} stroke="currentColor" strokeWidth="2.8" />
    <path d="M17.5 2.8v4.6h-4.6" {...line} stroke="currentColor" strokeWidth="2.8" />
  </Svg>
);

export const ChatIcon = ({ size = 20 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M4 5.5h16v10.5h-8l-4.5 4v-4H4z" fill="#fff" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M8 9.5h8M8 12.6h5" {...line} strokeWidth="2" />
  </Svg>
);

export const PlusIcon = ({ size = 18 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M12 5v14M5 12h14" {...line} strokeWidth="3.2" />
  </Svg>
);

export const LockIcon = ({ size = 15 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" {...line} strokeWidth="2.6" />
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="#ffd35a" stroke={INK} strokeWidth="2.4" />
  </Svg>
);

/** A wedge of cake: stands for "a piece". */
export const SliceIcon = ({ size = 22, tiny = false }: { size?: number; tiny?: boolean }) => (
  <Svg size={size}>
    {tiny ? (
      <path d="M9 17h6l-3-6z" fill="#f2b83d" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
    ) : (
      <>
        <path d="M3.5 18.5h17L12 4z" fill="#f2b83d" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M7 13.2h10" stroke="#fff4dc" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="12" cy="9.2" r="1.7" fill="#e5484d" stroke={INK} strokeWidth="1.4" />
      </>
    )}
  </Svg>
);

export const BladeIcon = ({ size = 22 }: { size?: number }) => (
  <Svg size={size}>
    <path d="M4 20c8-1 13-6 15-15l-9 9z" fill="#eef2f6" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M10 14l-5.2 5.2" stroke="#e5484d" strokeWidth="4.6" strokeLinecap="round" />
  </Svg>
);

export const PlateIcon = ({ size = 22 }: { size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="9" fill="#fff" stroke={INK} strokeWidth="2.2" />
    <circle cx="12" cy="12" r="5.2" fill="none" stroke="#6c9bd2" strokeWidth="2" />
  </Svg>
);

export const EyesIcon = ({ size = 22 }: { size?: number }) => (
  <Svg size={size}>
    <ellipse cx="7.6" cy="12" rx="4.4" ry="5.6" fill="#fff" stroke={INK} strokeWidth="2.2" />
    <ellipse cx="16.4" cy="12" rx="4.4" ry="5.6" fill="#fff" stroke={INK} strokeWidth="2.2" />
    <circle cx="9" cy="12.6" r="2" fill={INK} />
    <circle cx="17.8" cy="12.6" r="2" fill={INK} />
  </Svg>
);
