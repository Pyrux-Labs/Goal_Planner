# First screen · answers sooner

Measured on 2026-12-24 with production builds and the local Supabase. "Before" is `f4f7ddc`. The database library travelled with every screen although only the session watcher, the avatar and the Google button need it: now the browser asks for it once the screen is there (`lib/supabase/browser.ts`).

| JavaScript before the screen answers, as sent | Before | After |
|---|---|---|
| `/login` | 236.7 KB | **167.6 KB** |
| Today | 313.9 KB | **245.1 KB** |
| Calendar | 317.7 KB | **248.9 KB** |
| Goals, Stats | 259.0 KB | **190.2 KB** |
| Settings | 266.6 KB | **197.8 KB** |
| Landing · legal pages | 167.7 KB · 161.9 KB | the same, they never had it |

| First tap that gets an answer (median of 5, empty cache, CPU 4 times slower, 1.6 Mbps, 150 ms) | Before | After |
|---|---|---|
| `/login` | 2.05 s | **1.80 s** |
| Today | 2.62 s | **2.23 s** |
| Goals | 2.28 s | **2.09 s** |
| Settings | 2.36 s | **2.17 s** |

What is seen appears when it did before: largest paint around 0.8 s on the four.

| Copy kept for offline use | Before | After |
|---|---|---|
| Signed out | 63 files, 1234 KB | **43 files, 511 KB** |

The difference is the landing's pictures: nobody needs them without a connection.

What stays, on purpose:

- The animation library: 46.7 KB, and 46.8 KB loaded in parts, because the swipe needs its drag half.
- The rest of each screen is React and Next themselves.

## Accessibility

`e2e/a11y.spec.ts` runs axe (WCAG 2.2, A and AA) in both themes on the public pages, the app's screens, the first run and the pages of a goal, a habit and a person: 0 faults. Out of its reach: `/docs/api`, drawn by a third-party viewer, and `/~offline`, always dark because a static page has no nonce for the script that picks the theme.
