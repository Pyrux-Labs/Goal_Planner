# Database with a lot of data

Measured on 2026-12-25 on a local Supabase with 2,003 people (about 10 friends each), 220,000 records of the last month and 330,000 rows of change history, asking as one heavy person: 43 daily habits, two years of records, 60 events a month. Milliseconds, first call / repeated.

| What | Before | After |
|---|---|---|
| Friends' feed (`friend_feed(30)`) | 810 / 793 | 6.6 / 3.3 |
| A month of the calendar (`items_in_range`, 137 items) | 3.1 / 0.8 | same |
| Own records: a month · a year | 0.5 · 1.5 | same |
| Search people (`search_profiles`) | 4.0 / 1.9 | same |
| List of friends · a friend's profile · people in an item | 1.1 · 1.6 · 0.9 | same |
| Create an item · tick it · undo | 2.1 · 1.2 · 5.1 | same |
| Reminders to schedule (500) · to send (200) | 2.8 · 0.5 | same |
| What a connected app changed (`connection_history`, 30,000 rows of one person) | 69 | same |
| Daily delete of the change history | didn't exist | 125 the first time, 82 a normal night |

The feed used to ask who may see each of the last 14 days' records of everybody. It now starts from the person's friends and shared items, and gives the same rows. The daily delete reads the whole history table: an index just for it would cost on every write.
