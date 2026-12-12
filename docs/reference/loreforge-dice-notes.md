# Reference notes: LoreForge Works Dice

Study notes on a third-party dice app, kept as a source of ideas when revising The Director's
dice tray and other tray tools.

- **App:** LoreForge Works Dice ("LWD"), v1.5.2 — <https://dice.loreforge.works/>
- **Reviewed:** 2026-12-11, from the rendered page, its stylesheet, web manifest and main script
  bundle (mobile viewport).
- **Licence:** the bundle is marked proprietary — no copying, decompilation or redistribution.
  These notes describe behaviour and architecture only. **Do not lift its code, art, dice skins,
  sounds or theme palettes into gmtool**; reimplement ideas from scratch.
- **Not reviewed:** the signed-in experience (live rooms, account skins), the SWADE / D20 /
  Daggerheart control layouts beyond what the bundle reveals, and the lazy-loaded chunks
  (3D, physics, Supabase client). Items marked *(inferred)* come from minified code and may be
  slightly off.

## What it is

A phone-first, installable 3D dice tray. The top two-thirds of the screen is a physical tray
(felt surface, chamfered rim) drawn in WebGL; the bottom is a dock of dice controls. Dice are
thrown by tapping **Roll** or flicking the tray, and tumble with physics, sound and haptics.

## Features

| Area | What it does |
| --- | --- |
| Dice pool | d4, d6, d8, d10, d12, d20, d100 buttons. Each tap adds one die; a count badge shows how many. **Clear** empties the pool. |
| Modifiers | **Mod** stepper (− 0 +), **Keep: All / High / Low** cycling chip, **Explode** toggle. |
| Roll button | Full-width primary button whose label is the live formula ("Roll 1d20"). |
| Game systems | Standard, SWADE (trait / damage), D20 (check / other), Daggerheart (duality / other). Each has its own controls and its own result verdict. Current system shows as a short code (STD, SWADE, D20, DH) on the menu button. |
| Verdicts | Each roll gets a badge with a tone: neutral, success, raise, danger, hope, fear, crit ("ACED!", "TOTAL 14", …). |
| History | Sheet listing the session's rolls, capped at 50, saved locally. Rolls can be re-run. |
| Share card | A roll renders as an image card. **Copy Roll** puts the image on the clipboard; **Share** opens the native share sheet. Both fall back to plain text when the browser refuses. |
| Live rooms | Sign in (password or magic link) and join a room code to post rolls to a shared table log. Status chip: offline / reconnecting / connected. Daggerheart GM rolls can be sent as secret. |
| Appearance | 32 dice skins in tiers (free, Discord gift, subscriber, add-on), light/dark tray felt, and separate interface palettes (Dark, Alabaster, Parchment, plus more tied to skins). |
| Sensors | Dice sound effects, collision haptics, shake-to-roll (off by default, asks permission). Keeps the screen awake. |
| Install | PWA: standalone, portrait, with an in-menu hint for "Add to Home Screen". |

## Layout and interaction patterns

- **Stage + dock.** One full-height stage with floating pill buttons overlaid top-left (menu +
  system code) and top-right (history). No header bar, so the tray gets the space.
- **Collapsible dock.** A "Hide" handle shrinks the controls to a single row, leaving just the
  tray. The collapsed state is remembered.
- **Dock order follows the thumb:** die grid (4 columns) → mod stepper → option chips → big roll
  button at the very bottom.
- **Menu is a slide-in drawer**, grouped under small uppercase section labels: Game System,
  Tabletop Sync, Dice & Tray Appearance, Sound & Sensors, Interface Palette. Each setting row is
  title + one-line description + an On/Off chip.
- **Secondary screens are bottom sheets** (history, share, skins, account) built on the native
  `<dialog>` element with light-dismiss, a slide-up animation, and a half-height variant.
- **Empty states say what to do next** ("No rolls yet… Tap a die below or flick the tray").
- **A hint pill** over the tray ("Tap below or flick tray to roll") teaches the gesture.
- **Accessibility:** every icon button has an `aria-label` that includes state ("Add d20
  (1 selected)", "Open roll history (0)"); toggles use `aria-pressed`; system tabs use
  `role="tab"`; a visually hidden `<h1>`; stylesheet handles `prefers-contrast: more`,
  reduced motion, coarse pointers, short landscape screens and print.

## How it is built

| Layer | Choice |
| --- | --- |
| UI | React, CSS Modules (hashed class names), Inter font, an icon chunk |
| Build | Vite (Rolldown), Lightning CSS, vendor chunks split and preloaded |
| 3D | three.js through react-three-fiber, custom shader materials for skins |
| Physics | Rapier (WASM): convex-hull colliders per die shape, continuous collision detection |
| State | zustand store *(inferred)* |
| Audio | Howler for sampled clacks/thuds plus Web Audio oscillators; per-skin "audio profile" (acrylic, glass, metal, stone, wood, synth, sleighbell) |
| Backend | Supabase (auth + Postgres realtime), loaded only when the user opens rooms/sign-in |
| Analytics | Cloudflare Web Analytics beacon only |

### Ideas worth borrowing

1. **Decide the result first, animate second.** The roll engine is pure: input (system, pool,
   modifier, options) → a result object. Only then does it build a "physics request" telling
   each 3D die which face to land on *(inferred)*. The simulation is run ahead of time from a
   seed and played back, so the maths never depends on the animation, and the app has a timeout
   that completes the roll even if the visuals stall.
2. **Fair random numbers.** Uses `crypto.getRandomValues` with rejection sampling (no modulo
   bias), falling back to `Math.random`. The RNG is injectable, so the engine is testable.
3. **One result object feeds every surface.** Each roll returns: id, mode, formula, label,
   total, modifier, per-die breakdown (rolls, dropped, aced), verdict `{badge, tone}`, a
   plain-text line for copying, a markdown line for the room feed, a payload for the server,
   and the original input for re-rolling. History, share card, toast and sync all read from it.
4. **d100 is two d10s** (tens + units) and d10 has a "0 means 10" label mode — handled as
   labelling, not as special dice.
5. **Explode and keep are generic options** on the standard pool: an exploded die keeps its
   list of rolls; dropped dice stay in the breakdown, shown struck through.
6. **Versioned storage keys** (`…_prefs_v1`, `…_local_history_v1`), every read wrapped in
   try/catch with field-by-field validation and safe defaults.
7. **Theming by semantic tokens.** One `data-theme` attribute on `<html>` swaps a full set of
   CSS variables: backgrounds (`base` / `panel` / `surface` / `surface-elevated` / `glass`),
   text (`heading` / `primary` / `secondary` / `muted` / `dim` / `brand`), borders, two shadow
   weights, and role colours each as a set of four (solid, subtle background, border, text).
   Themes also set a tiling background texture and blend mode. Tray felt, dice skin and
   interface palette are three independent choices.
8. **Share card as SVG → canvas → PNG**, with a graceful ladder: image share → image
   clipboard → text clipboard → message explaining what happened.
9. **Feedback is rate-limited and proportional.** Haptic pulses scale with impact strength and
   are throttled; sound pitch is jittered slightly per hit; shake detection needs two jolts in
   a short window, then has a cooldown.
10. **Realtime room log done simply.** Load the latest 50 rows, subscribe to inserts filtered
    by room code, de-duplicate by id, and re-fetch when the tab becomes visible again — with a
    visible connection status.
11. **Heavy or optional code is lazy-loaded** (auth/sync client), keeping first load to what a
    solo offline roller needs.

## Where this could apply in gmtool

gmtool today (as of this review): `rollPool` in `src/dice/roller.js`, which takes an injected
RNG (the `<dice-tray>` passes `Math.random`); rule-packs in `src/dice/rulepacks/`; a small
`<dice-tray>` web component (`src/components/dice-tray.js`); namespaced `localStorage` via
`createStore` in `src/core/store.js`; and no runtime framework or runtime dependencies. The Director is offline-first and tablet-sized, so the 3D tray, accounts
and live rooms are poor fits; the cheap wins are in the engine contract and the tray UI.

| Idea | Fit | Note |
| --- | --- | --- |
| Rich roll result object (formula, breakdown, verdict + tone, copy text, re-run input) | High | Rule-packs already interpret rolls; standardise what they return so history and display share one shape. |
| Verdict badge with tone colours | High | Maps directly onto rule-pack outcomes (e.g. BRP/CoC success levels, VANITY stumble, panic bands). |
| Roll history sheet with re-roll, capped and persisted | High | Useful at the table for "what did I just roll?". |
| Pool builder: tap-to-add dice with count badges, mod stepper, live formula on the roll button | High | Replaces typing; big touch targets suit the iPad. |
| Keep high/low and explode as generic options | Medium | Only if a supported system needs them. |
| `crypto.getRandomValues` default RNG, injected RNG kept for tests | Medium | `roller.js` already takes an RNG; only the tray's `Math.random` default needs swapping. |
| Semantic theme tokens + `data-theme` palettes | Medium | A light "daylight con hall" palette may read better than dark on a tablet under bright lights. |
| Collapsible tool dock; bottom sheets on `<dialog>` | Medium | Fits the existing tray tools without a framework. |
| Copy roll as text / share card | Low–medium | Text copy is trivial; image card is optional polish. |
| Haptics and sound | Low | iPad Safari has no vibration API; sound at a con table is debatable. |
| 3D physics tray | Low | Would add three.js and a WASM physics engine to a no-dependency app. |
| Live rooms / accounts | Out of scope | Conflicts with "no server, no wifi". |
