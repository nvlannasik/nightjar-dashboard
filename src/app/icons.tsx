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
// The section glyphs the Monitor pages' empty states and panels wear (parts.ts ICON): each is
// drawn from what it labels, and repeats only where the meaning does (the wrench is remediation
// wherever remediation is named, the chip is the model).
export const IconIncidents = () => <Ico><path d="M10.3 4 2.4 18a1.9 1.9 0 0 0 1.7 2.9h15.8a1.9 1.9 0 0 0 1.7-2.9L13.7 4a1.9 1.9 0 0 0-3.4 0Z" /><path d="M12 9.5v4" /><path d="M12 17.2h.01" /></Ico>;
export const IconSearch = () => <Ico><circle cx="10.5" cy="10.5" r="7" /><path d="m20.5 20.5-5.1-5.1" /></Ico>;
export const IconWrench = () => <Ico><path d="M14.6 6.4a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.7-3.7a6 6 0 0 1-7.9 7.9l-6.8 6.8a2.1 2.1 0 0 1-3-3l6.8-6.8a6 6 0 0 1 7.9-7.9Z" /></Ico>;
export const IconSpeech = () => <Ico><path d="M20.5 14.5a2 2 0 0 1-2 2H7.8L3.5 20.8V5.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2Z" /></Ico>;
// Three gates on a line: the code around the model, deciding.
export const IconHarness = () => <Ico><path d="M3 12h18" /><path d="M7 8v8" /><path d="M12 8v8" /><path d="M17 8v8" /></Ico>;
export const IconChip = () => <Ico><rect x="7" y="7" width="10" height="10" rx="1.7" /><path d="M10 3.2v3.4" /><path d="M14 3.2v3.4" /><path d="M10 17.4v3.4" /><path d="M14 17.4v3.4" /><path d="M3.2 10h3.4" /><path d="M3.2 14h3.4" /><path d="M17.4 10h3.4" /><path d="M17.4 14h3.4" /></Ico>;
export const IconRepeat = () => <Ico><path d="m17 2.6 3.4 3.4L17 9.4" /><path d="M3.6 11.4V10a4 4 0 0 1 4-4h12.8" /><path d="M7 21.4 3.6 18 7 14.6" /><path d="M20.4 12.6V14a4 4 0 0 1-4 4H3.6" /></Ico>;
// A page with a folded corner and lines of text: a postmortem draft.
export const IconPostmortem = () => <Ico><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Z" /><path d="M14 3v5h5" /><path d="M9 13h6" /><path d="M9 17h4" /></Ico>;
