# Reminders job · one person's dead devices no longer hold everyone else

Measured on 2026-12-24 with a production build and the local Supabase. One run of `POST /api/jobs/reminders` with 61 reminders due: 60 people with one device that answers in 150 ms and, first in the queue, one person with 3 devices that never answer (each send gives up after 10 s).

| | Before (one by one) | After (`lib/push-queue.ts`) |
|---|---|---|
| The other 60 people get theirs, first / median / last | 30.1 s / 34.6 s / 39.0 s | **0.12 s / 0.12 s / 0.28 s** |
| Whole run | 39.3 s | 10.3 s (what the dead devices take) |

The job runs every minute, so before this a few devices like those were enough to make every run overlap the next one.

Up to 50 people are sent to at the same time, all of a person's devices in parallel. A device that fails twice in a row is left alone until the next run (one failure can be a hiccup, and a reminder that isn't sent in its run never is). A run claims 200 reminders at most: with every device timing out it ends in 40 s.
