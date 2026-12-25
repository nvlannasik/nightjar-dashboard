# nightjar-dashboard

The dashboard of the Nightjar agent: a React single-page app (Vite, React Router, TanStack Query) that reads the
agent's `/api/v1` and is served by nginx. The API's contract is `api/openapi.yaml` (vendored from the `nightjar`
repository at the commit in `api/SOURCE`); `npm run api` regenerates `src/api/schema.d.ts` from it.

```
npm ci --ignore-scripts
npm run dev          # Vite, with /api/v1 proxied to a port-forwarded agent on :3000
npm test             # vitest + jsdom
npm run typecheck && npm run lint
npm run build
```

Node 26 (`.nvmrc`).

## What is where

- `src/styles` is the whole look and nothing else has any. Six sheets, in cascade order (`index.css` imports them):
  `tokens.css` (colour, size, space, time: every value the others use), `base.css` (the page, the words, the icon),
  `parts.css` (the parts a page is made of), `scene.css` (the night at the top of a page), `layout.css` (the
  frame and how it gives way to a phone), `prose.css` (text a model wrote). The top of `index.css` lists the rules
  that no page prints yet.
- `src/ui` is the parts, one component for each part of `parts.css` and friends: `Button`, `Dialog`, `Menu`,
  `Field`, `Table`, `Scene`, `Read` (the one answer to "the read failed"), `useConfirmGuard`. A part prints its
  class and takes its words and its data from the page that uses it.
- `src/lib` is what has no markup: formatting, wording, the proposed first password, the pure parts of a page's logic.
- `src/pages` has a page each, with the pieces only it uses in a folder of its own name. `src/app` is the shell
  (the sidebar, the phone's tabs, the finder, the router), `src/api` the client and its reads, `src/text` the
  rendering of text that a model or a log wrote (always as text, never as markup).

`docs/parity.md` lists every address of the old dashboard against what answers it now, and what differs on purpose;
`src/app/roles.test.tsx` is the table of every route against every role (a route without a row fails it).

## The rule for a new part

1. A rule in the stylesheet it belongs to (`parts.css` for a part, `layout.css` for how the frame moves, ...),
   built from the tokens: `var(--ink-3)`, `var(--radius-control)`. No colour and no size outside `src/styles`: a
   component never has a `style` with a number or a colour in it (a width that comes from data is the one exception).
2. A component in `src/ui` that prints the class, and a test next to it.
3. Every class a component prints has a rule: `src/styles/classes.test.ts` reads the class names from the source and
   from the stylesheets and fails on one that no sheet has. The other way round is a rule to keep or delete: a rule
   that nothing prints belongs to a page still to come and is listed at the top of `src/styles/index.css`, or it goes.
4. A confirm button of a dialog takes `useConfirmGuard()` (`src/ui/confirm.ts`): no press counts in the first 600 ms.

## The browser run

`scripts/shots.cjs` opens every page in Chromium under the CSP that ships, at 390, 820, 1440 and 1920 px in both
schemes, and fails on a console error, a CSP refusal, an element wider than the window, a control under 24 px or
covered, and on the behaviours it checks (the finder from the keyboard, the preview beside the list at 1440 and not at
1024, the way hanging down on a phone, no running animation under reduced motion, an hour offline, Back after ten
minutes, a link to a part of a page, the download of a draft). It is not part of CI: it needs a browser.

```
npm run build
PW=<path to the playwright module> CHROME=<chrome binary> node scripts/shots.cjs <outdir>
```

It starts `scripts/serve-dist.mjs` itself (which answers `/api/v1` from `src/test/fixtures.ts`) once for each state of the
Overview that a page differs by (`OVERVIEW=drawn`, `real`, `empty`), and stops it. `BASE=http://host:port` uses a
server of your own instead; `ONLY=pages` or `ONLY=behaviour` runs half. The images go to `<outdir>`; they are not
committed.
