# Goal Planner — product

## What it is
A personal planner where a goal for the year turns into daily habits, tasks and events. Calendar, stats, friends who share habits, and an API/MCP so personal AIs can manage it. Web first (www.goalplanner.com.ar); Android later.

## Who it is for
Students and young professionals, Spanish and English speakers (Argentina first). They plan the year in January, then live in the day view on the phone and the week on the laptop.

## Jobs
1. Decide one or a few goals for the year.
2. Turn each goal into habits (repeating checks) and tasks/events on the calendar.
3. Every day: see what's due, tick it off, keep the streak.
4. See the year fill up and know if the goal is on track.

## Brand commitments (binding)
- Made by Pyrux (Rosario). The Pyrux background (warm near-black, star field, orange nebula) and its coral `#ff7b3d` are the brand.
- The v1 identity Gino liked: a left rail of icons, the ember orange gradient (#d94e06 → #ff5500 → #ff8548), icons on goals.
- Spanish and English everywhere, switchable from any screen.
- Dark by default, light available.
- No measurable habits (values, units, weights): out of scope.

## Platform
web (Next.js), mobile-first but with a distinct desktop composition.

## Voice
Rioplatense Spanish / plain English. Short, direct, warm. Name actions by what happens ("Crear objetivo", "Marcar hecho").

## Positioning
The planner for one goal a year, kept alive by small daily habits. Not a to-do list and not a habit tracker alone: the goal gives the habits a reason, and the year sky shows the progress. Paid references it sits next to: Structured (timeline), Amie (today + calendar), Notion Calendar (desktop density), Sunsama (planning ritual).

## Operating context
- Daily use on the phone, a few seconds at a time (tick, add, close); weekly and monthly planning on a laptop.
- Spanish (rioplatense) first, English equal. Time zones matter: series are stored in local time and expanded per zone.
- Personal AIs manage it too, through MCP and the REST API, so every action has a plain name and an undo.
- Free, no ads, PWA. Payments exist in code but stay off until launch (`paywall_enabled` false).

## Evidence on hand
- Gino's review of v2 (2026-12-07): it read as a generic AI-made app; v1's personality (icon rail, ember gradient, onboarding, goal icons) was missed; desktop looked like a stretched phone; the first login hit a 404; quick-add asked for the title twice.
- Decisions that came out of it are recorded in the F13 plan and in this file's brand commitments.
- No user research yet beyond Gino and friends using v1; the first real sign-ups come with the v2.0 launch.

## Product principles
1. The goal is the frame, the day is the work: every screen answers "what do I do today for what I want this year?".
2. One bold moment (the year sky); everything else is calm and fast.
3. Typing beats forms: one input understands "gym lun mié vie 7am".
4. Desktop and phone get their own composition, never one stretched into the other.
5. Nothing measurable: a habit is done or not done.
6. Private by default; friends see only what you share.
