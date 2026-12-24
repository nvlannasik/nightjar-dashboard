// The picture beside the sign-in form: the bird on its branch, a few days of incidents on it. It is drawn on
// its own box (880 by 1000) and cropped to the column, so it only ever shows what is near the branch. All colours
// are the night's own tokens, so it follows the theme like everything else.
const DAYS: [number, number][] = [[60, 2], [104, 1], [752, 1], [796, 2]];

export function GateNight() {
  return (
    <div className="nj-gate__night nj-night" aria-hidden="true">
      <svg viewBox="0 0 880 1000" preserveAspectRatio="xMidYMax slice">
        <rect x="0" y="690" width="880" height="26" fill="var(--slate)" />
        <g transform="translate(150 118) scale(4.7)">
          <path d="M8 74 L30 68 C38 54 54 46 72 46 C88 46 98 52 102 58 L112 61 L102 64 C96 72 84 75 68 75 L30 75 Z" transform="translate(0 47)" fill="var(--ink)" />
          <g transform="translate(0 47)">
            <path d="M96 63 Q102 64 106 62" stroke="var(--night)" strokeWidth="1.3" strokeLinecap="round" fill="none" />
            <circle cx="86" cy="55" r="7.5" fill="var(--amber)" />
            <circle cx="88" cy="55" r="3.3" fill="var(--on-amber)" />
          </g>
        </g>
        <g fill="var(--twilight)">
          {DAYS.flatMap(([x, n]) => Array.from({ length: n }, (_, i) => <rect key={`${x}-${i}`} x={x} y={668 - i * 20} width="34" height="14" rx="4" />))}
        </g>
        <rect x="796" y="628" width="34" height="14" rx="4" fill="var(--ember)" />
      </svg>
    </div>
  );
}
