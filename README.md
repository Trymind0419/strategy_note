# Strategy Note

**A tactics notebook for amateur football teams: the coach draws the play once, and every player watches it move step by step on their phone.**

<p align="center">
  <a href="https://trymind0419.github.io/strategy_note/"><b>▶ Try the live demo</b></a>
  &nbsp;·&nbsp; no sign-up, runs in your browser (desktop or phone)
</p>

<p align="center">
  <img src="docs/demo-playback.gif" alt="Animated tactic board: a winger dribbles to the byline, cuts the ball back, and a late-arriving midfielder scores" width="588">
</p>

<p align="center"><sub>One of the five built-in example plays, “Cutback after reaching the byline”, shown at 1× speed. Every frame is rendered by the app itself.</sub></p>

---

## The idea

Amateur teams (Sunday-league sides, university clubs, five-a-side groups) mostly share tactics through group-chat messages and photos of a whiteboard. That approach runs into four problems:

| Problem | What actually happens |
|---|---|
| **Words and photos don't show movement** | A photo says where players stand, not *who runs where, and when*. |
| **Tactics content is made for pros** | YouTube breakdowns assume professional fitness, skill and training time. Copy them as they are and amateurs fail. |
| **There is no time before kick-off** | The team meets 10–20 minutes before the game. That is not enough time to explain a play. |
| **Know-how disappears** | When the coach or half the squad changes, the agreed plays go with them. |

**Strategy Note** turns each tactic into a short **animated, captioned sequence of steps**. Each step says who does what. Players can open it on a phone and understand their job in under a minute.

The full product vision has three parts:

1. **Library.** Ready-made attacking tactics written for amateur level, tagged on several axes: phase of play, pitch zone, formation, situation (e.g. *vs low block*) and difficulty (beginner / intermediate / advanced).
2. **Team notebook.** Coaches copy library tactics into their team, adapt them or draw their own, and attach short tips.
3. **Sharing.** Players see the team's published tactics, match plans and their own highlighted role on the board.

> **Current status: Phase 1 of 6.** The core of the product, the **tactic board** (editor and animated player), is built and tested. Accounts, teams, the tactics library and sharing are specified and come next. See the [roadmap](#roadmap).

---

## What works today

### 📚 Five example plays, ready to watch

Pick one from the **Example plays** bar in the [live demo](https://trymind0419.github.io/strategy_note/). Each one is written for amateur level, and every step has a caption saying who does what.

| Play | Level | Type | What it teaches |
|---|---|---|---|
| **Cutback after reaching the byline** | Intermediate | Final third | Get to the byline and pull it back to a runner who arrives late. Defenders are facing their own goal. |
| **One-two to beat a defender** | Beginner | Combination | Pass into the striker's feet, sprint past your marker, and take the return first time. |
| **Full-back overlap and cross** | Beginner | Wide play | Make a 2 v 1 on the wing, then cross for near-post and far-post runs. |
| **Win it and break in three lanes** | Beginner | Counter-attack | After winning the ball, play forward at once, use both wings, and finish at the far post. |
| **Near-post corner flick-on** | Beginner | Set piece | Drive the corner to the near post, flick it on, and score at the far post. |

<p align="center">
  <img src="docs/demo-counter.gif" alt="Animated counter-attack: the ball is won in midfield, played forward, switched to the free winger and crossed for a far-post finish" width="688">
</p>

### ▶ Viewer: watch a play step by step

<img src="docs/screenshot-viewer.png" alt="Viewer with the pitch, step caption, playback controls and the list of steps" width="820">

- Smooth **animated playback** between steps. Each step **holds** first, so arrows can be read, then players and the ball **move** with ease-in-out easing.
- **Play/pause, previous/next step, restart, loop, 0.5×–2× speed** and a scrubbable progress bar.
- **Click any step** in the list to jump straight to it. The caption always tells you what is happening.
- **Keyboard:** Space plays or pauses; ← and → go to the previous or next step.
- Respects **`prefers-reduced-motion`**: it steps frame by frame instead of animating.

### ✏️ Editor: draw a play in minutes

<img src="docs/screenshot-editor.png" alt="Editor with tool bar, palette, formation presets, the pitch and the steps panel" width="820">

- **Add players, ball and cones**: click a palette item or drag it onto the pitch, then drag tokens to move them.
- **Five arrow types**: pass, run, dribble (wavy), shot and cross. Each arrow has adjustable curve and draggable end points.
- **Zones** (ellipse or rectangle) and short **text notes** highlight spaces and cues.
- **Formation presets** (4-4-2, 4-3-3, 4-2-3-1, 3-5-2, 3-4-3) line up a whole team in one click. The opponent is mirrored automatically.
- **Steps (frames):** *Add next step* copies the current step, and **Move along arrows** places every player and the ball at the end of their arrows. Steps can be reordered by dragging, deleted, given a caption and given a duration.
- **Full pitch or attacking half.** The half-pitch view stands vertically, with the goal at the top.
- **Undo/redo** (50 levels, Ctrl+Z / Ctrl+Shift+Z), **preview**, and **publish checks**: a play can't be published while a step has no caption.

### 📱 Mobile

<img src="docs/screenshot-mobile.png" alt="Viewer on a 375 px wide phone screen" width="280">

Players mostly look at plays on a phone, so the viewer is built for a 375 px wide screen. End-to-end tests check that every control fits without horizontal scrolling.

---

## How it works

```
┌────────────── app/ (React + Vite) ───────────────┐      ┌──── svr/ (Hono on Bun) ────┐
│  BoardEditor ──┐                                 │      │  /api/health               │
│                ├─► BoardCanvas (SVG renderer)    │ /api │  SQLite (bun:sqlite, WAL)  │
│  BoardPlayer ──┘        ▲                        │ ───► │  SQL migrations            │
└─────────────────────────┼────────────────────────┘      └────────────────────────────┘
                          │ uses
┌─────────────────────────┴──── shared/ ───────────────────────────────────────────────┐
│  schema.ts    Zod schema for a play (limits, 200 KB cap, publish rules)              │
│  ops.ts       pure edit operations: add / move / delete / add step / along arrows    │
│  timeline.ts  playback math: time → { frame, phase, interpolated positions, opacity }│
│  presets.ts   formations · samplePlays.ts  the five example plays                    │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

**A play is plain JSON.** *Objects* (players, ball, cones) exist across the whole play. Each *frame* is one step and stores where every object stands, plus that step's arrows, zones, notes, caption and duration. Coordinates run 0–100 on both axes of a 105 × 68 m pitch.

```jsonc
{
  "schemaVersion": 1,
  "pitch": { "type": "full11", "view": "half" },
  "objects": [{ "id": "u7", "type": "player", "team": "us", "label": "7", "name": "Winger" }, …],
  "frames": [
    {
      "caption": "7 receives wide and dribbles to the byline; 9 runs to the near post",
      "durationMs": 1600,
      "positions": { "u7": { "x": 70, "y": 88 }, "ball": { "x": 71.5, "y": 87 }, … },
      "arrows": [{ "kind": "dribble", "from": { "x": 70, "y": 88 }, "to": { "x": 95, "y": 80 }, "attachTo": "u7" }]
    },
    …
  ]
}
```

- **Shared validation.** The same Zod schema runs in the browser and on the server. It caps players per team, frames, arrows and coordinates, and rejects anything over 200 KB. Nothing unchecked reaches the database.
- **Pure functions for every edit.** The editor changes a play only through the functions in `ops.ts`, which return new objects. That keeps undo/redo trivial and makes each operation unit-testable.
- **Deterministic playback.** `stateAt(play, timeMs)` is a pure function. Each frame spends its first 40 % holding, with arrows visible, and its last 60 % moving to the next frame. The React player only advances a clock with `requestAnimationFrame` and draws whatever `stateAt` returns, and the same function generated the GIF above.
- **SVG rendering, no canvas library.** The board is ordinary SVG built with React, so it stays sharp at any size and can be tested with DOM selectors.

---

## Run it locally

Requires [Bun](https://bun.sh) 1.1 or newer.

```bash
bun install
bun run dev          # starts svr on :9101 and app on :9100
```

Open **http://localhost:9100/dev/board**. Pick a play from **Example plays**, or click **New 4-4-2** to start drawing. Your board is saved in the browser's localStorage as you work.

To build the static live demo yourself (board only, no backend), as the GitHub Pages workflow does:

```bash
VITE_DEMO=1 VITE_BASE=/strategy_note/ bun run --cwd app build   # output: app/dist
```

Ports can be changed with the `APP_PORT` and `SVR_PORT` environment variables. The frontend's `/api` proxy follows `SVR_PORT`.

### Tests

```bash
bun run test         # 35 unit tests: schema limits, timeline interpolation, edit operations, server
bun run typecheck    # TypeScript across shared, svr and app
bun run e2e          # Playwright: desktop + 375 px mobile (uses your installed Chrome)
```

## Tech stack

| Layer | Choice |
|---|---|
| Runtime and package manager | Bun (workspaces: `shared`, `svr`, `app`) |
| Frontend | React 19 + Vite + TypeScript |
| Tactic board | Hand-written SVG components (no canvas or diagram library) |
| Backend | Hono on Bun |
| Validation | Zod, shared by frontend and backend |
| Database | SQLite via `bun:sqlite` (WAL), with SQL migrations |
| Tests | `bun test` (unit and API), Playwright (E2E, desktop and mobile) |

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 0 | Project setup: workspaces, Hono API, SQLite, migrations, Playwright | ✅ Done |
| 1 | **Tactic board**: editor and animated player, presets, undo, validation | ✅ Done |
| 2 | Accounts and teams: sign-up, sessions, invite links, roles (owner / coach / player) | Next |
| 3 | Tactics library: 20 seed attacking tactics, multi-axis filters, search, tactic detail pages | Planned |
| 4 | Team tactics and tips: copy from library, draft/publish, optimistic locking | Planned |
| 5 | Match plans, read receipts, share links, favourites, “my role” highlight | Planned |
| 6 | Production build and deployment | Planned |

## Project layout

```
app/      React frontend: board/ (BoardCanvas, BoardEditor, BoardPlayer), pages/
svr/      Hono API: SQLite connection and migrations
shared/   Zod schema, edit operations, playback timeline, presets, example plays
e2e/      Playwright tests
docs/     README images (generated from the running app)
.github/  GitHub Pages workflow: unit tests, then builds and deploys the live demo
```
