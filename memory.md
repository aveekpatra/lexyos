# Memory: Lexyos (web, backend, Mac)

Last updated: 2026-10-03

Two repos:
- `lexyos` (this one): Next.js 16 web + Convex backend. Pushes to `main` deploy the website on Vercel (www.lexyos.com). Convex prod: `CONVEX_DEPLOYMENT=prod:disciplined-mallard-514`.
- `lexyos-mobile`: Expo SDK 57 React Native client (Android first) at `/Users/aveek/Downloads/Projects/lexyos/lexyos-mobile`, private repo `aveekpatra/lexyos-mobile`. Custom UI (no Expo UI), Skia for the completion check and timer bar, focus timer with a scheduled "time's up" notification, adaptive icon from the Mac geometry (`scripts/icons.swift`). APK built locally with Gradle (see its README); OTA via `eas update --channel production --environment production` (EAS project `aveek.patra/lexyos-mobile`, runtime = app version). `lexyos://demo` shows sample data. Replaces the Kotlin `lexyos-android` repo.
  - Home-screen widgets (v1.3.0, `src/widgets`): Today, Up next, Schedule, Focus, Activity (tabs Week/Month/Streak), Week, Progress, Add task. Data from `GET /widget/summary` and taps via `POST /widget/action` (`convex/http.ts`, per-device widget token in `convex/widgets.ts`). Tabs saved per widget id (`state.ts`). Only the Pomodoro ticks (native Chronometer patch in `patches/`); everything else uses clock times. `scripts/widget-preview.sh` renders every size/state on the Mac (WebKit) and makes the picker previews; `validate.tsx` runs the real tree builder. No React fragments in widget code (the library cannot build them). Widgets were designed after two critic-agent roasts; user's bar: visuals over text, scrolling lists, thumb tabs, realistic ranges, iOS-widget quality.
- `lexyos-mac`: native macOS client at `/Users/aveek/Downloads/Projects/lexyos/lexyos-mac`, private repo `aveekpatra/lexyos-mac`, installed as /Applications/Lexyos.app, now 0.3.3 build 15.

## What exists

**Backend (Convex)**
- Tasks with history (`taskEvents`, `tasks:history`), task-to-task links (`taskLinks`, `tasks:link|unlink|links|byNumber`).
- Knowledge graph `graphEdges` (`convex/lib/graph.ts`): mentions (`#142`, `[label](#142)`, `[[Title]]`, `[[Title|alias]]`, `[[Title#Heading]]`) parsed on save; `via: "link"` edges from `graph:connect|disconnect`; `graph:related` merges edges and taskLinks.
- Notebooks and notes: `notebooks`, `notes`, `noteEvents` (story), `noteRevisions` (one per 10-minute session). `notes:titles` feeds link pickers. Notes mutations take `client: "mac"` for the actor (web by default).
- #570 fix: `[[links]]` resolve when their target note is created or renamed (`relinkTitles` in `convex/notes.ts`), and every note save re-reads its links.
- Rule: every task has a project or a date; only project tasks may be undated. Clearing a date removes its times.
- Server Google sync: push worker `convex/googleSync.ts` (opt-in via `syncTimeZone`, used by the Mac), 5-minute pull cron `convex/calendarPull.ts`.
- Agent/MCP tools in `lib/ai/tools.ts` (in-app agent and `/api/mcp`): knowledge tools plus `link_tasks`, `unlink_tasks`, `connect`. The prompt says relating is not nesting: `parentTaskId` only splits work into parts (the agent once made subtasks when asked to link).

**Web**
- Notes at `/notes/[[...id]]` (`components/notes/NotesView.tsx`): notebooks column with search (results replace it and hide the notes list), resizable notes list, note page with title, editor, Connections, collapsible History; notebook create/edit/delete, move note, delete note. Sidebar has a Notes entry; unified search finds notes.
- Link-aware Tiptap editor (`components/editor/MarkdownEditor.tsx`, `refs.ts`, `links.tsx`, `LinkMenu.tsx`, `lib/link-targets.ts`): `#` + number, `@`, `[[`, Cmd-K on a selection; links render as chips. Tables, ==highlights==, callouts and headings 1-6 round-trip; the editor saves only after a real edit, so reading never rewrites Mac Markdown.
- Task page: Connections (link a task or a note, remove "link" connections) and Activity with slip summary (`components/task-detail/TaskStory.tsx`).
- The web still has its own Overdue page and browser-side Google sync.

**Mac (SwiftUI, macOS 26.2+, Speek's shell)**
- Rail (top to bottom): Today, Tasks (Inbox), Calendar, Notes, Settings at the bottom; Go menu Cmd-1 to Cmd-4 in the same order. Inbox board with an Overdue column before Today; project boards; detail pane (Markdown notes, subtasks, Connections, Activity); optimistic drag and drop with rollback.
- Calendar (`Calendar/`, rail item under Tasks, Go > Calendar Cmd-3): Day, Week and Month views of dated tasks and Google events. Week/Day: time grid, drag to move (day and time), drag up onto the all-day row to drop the time, resize, double-click to add at that quarter hour. Month: rows grow with the busiest day (no "N more"), drop to move, double-click to add. Repeating tasks are projected onto their future dates (faded, read-only; port of convex/lib/recurrence.ts in `CalendarMath.swift`); daily repeats are left out of Month. Overdue open tasks show on today in pink. Option-Cmd-Left/Right page, Option-Cmd-T today. The sidebar mini calendar is now a dropdown (`DateJumpButton`) on the Inbox, Timeline and Calendar headers. Today's rail icon is now sun.max.
- Timeline (`Board/TimelinePane.swift`): day hour grid on Tasks and Today, title-bar toggle next to Agent (Cmd-T). Drop a card to schedule (dashed preview), drag to move, pull the bottom edge to resize, "Remove time" in the context menu; follows the board's day; calendar events read-only; open tasks only.
- Linking as you type (`Design/LinkEditor.swift`, NSTextView): same triggers as the web; rendered `#142` reads "#142 Title".
- Title bar: Back/Forward (Cmd-[ / Cmd-]), sidebar toggle (Ctrl-Cmd-S) on Tasks and Notes only, Timeline, Agent (Cmd-J).
- Notes: notebooks + search, notes list, Notion-style page with Connections and History.
- Focus droplet, menu bar window, quick add, URL commands `com.aveekpatra.lexyos://focus/...` and `://agent/ask?q=`.
- `scripts/install.sh`: Release build (nice, -jobs 4), local signing identity, install to /Applications. Bump `CURRENT_PROJECT_VERSION` in project.yml on each install.

## Decisions

- Mac talks only to Convex (plus the website for the agent). Business rules and Google live in the backend.
- Knowledge graph is invisible (no graph view); it serves backlinks and the agent.
- Overdue excludes Google Calendar events. Mac never calls `tasks:rolloverOverdue`.
- Focus droplet design is user-approved. No custom icon animations in the sidebar. No target/scope icon.
- User consents to direct Convex prod deploys, pushes and testing.

## Lessons

- Never claim something shows on screen without the user confirming it.
- Keep builds rare and niced; the user hates laptop heat and keychain prompts.
- Convex: new modules need entries in `convex/_generated/api.d.ts` before `tsc`; helpers go in `convex/lib/`.
- Testing as the user from the CLI: `agent: {secret, userId}` with AGENT_SECRET from `npx convex env get`, never printed; delete throwaway data after.
- zsh: never name a shell variable `path`.
- Android native builds: if CMake suddenly adds macOS flags (`-arch`, `-isysroot`), run `./gradlew --stop` and rebuild; a stale Gradle daemon causes it.
- `ps %cpu` is a lifetime average; use `top` for current CPU.
- `/Applications/ego lite.app` is the user's own browser; never launch it headless (it opens in their running session). Use `scripts/widget-preview/snap.swift` (WKWebView) for screenshots.
- `expo prebuild` deletes `android/local.properties`; write `sdk.dir=/opt/homebrew/share/android-commandlinetools` again before Gradle.

## Not yet seen by the user

- Web: Notes pages, editor chips and pickers, Connections, Activity.
- Mobile 1.3.0 widgets on a real phone: picker previews, list scrolling, tab taps, live Pomodoro digits.
- Mac: Timeline pane, inline link pickers, Back/Forward, sidebar toggle.
- Mac-driven Google Calendar updates for moves and completions (not confirmed in production).

## Next session starts with

Ask how the 1.3.0 widgets behave on the phone (scrolling, tabs, previews, timer), then the Mac Timeline and web Notes; fix what they flag.

## Open questions

- Remove the web Overdue page too (the Mac shows an Overdue column instead)?
- Should the web stop browser-side Google sync and pass `syncTimeZone` like the Mac?
- Web pull route asks Google for times in the server zone (likely UTC); may shift times. Fix like `calendarPull.ts`.
- `[[wiki]]` links resolve by title; consider link-by-id with title display.
- Subtasks the agent once created in place of links may need turning back into links (user to name them).
- Two leftover sample tasks (#377, #135) may need deleting.
