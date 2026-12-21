// Hand-drawn inline glyphs, ported from the TS dashboard's parts.ts ICON table: stroke-only on
// currentColor, aria-hidden, so they take whatever ground (ink rail) they sit on.
const Ico = ({ children }: { children: React.ReactNode }) => (
  <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>
);
export const IconOverview = () => <Ico><path d="M3 21h18" /><path d="M7 21v-7" /><path d="M12 21V4" /><path d="M17 21v-11" /></Ico>;
export const IconBolt = () => <Ico><path d="M13.2 2.4 4.4 13.6h7.1l-1 8 8.8-11.2h-7.1l1-8Z" /></Ico>;
export const IconPeople = () => <Ico><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8" /><path d="M18.5 14.2a6.5 6.5 0 0 1 3 5.8" /></Ico>;
export const IconMenu = () => <Ico><path d="M4 7h16" /><path d="M4 12h16" /><path d="M4 17h16" /></Ico>;
export const IconClose = () => <Ico><path d="m6 6 12 12" /><path d="m18 6-12 12" /></Ico>;
