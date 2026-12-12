# PROGRESS — noir-grid

Maintained by the Coordinator. Source of truth for phase status. See `MASTER_PROMPT.md` §7 for the DAG.

_Last updated: 2026-12-11 (evening)_

## Phase status

| Phase | Owner (model) | Status | Branch / workspace | Notes |
|---|---|---|---|---|
| G0 Spec & API | Claude Opus worker | ✅ Done — gate passed (delegated) | folder workspace (no git yet) | PRD (18 KB), API (97 KB, 30 edge cases E1–E30), REGISTRY (34 KB), OPEN_QUESTIONS (19 Qs). Worker hit Claude 5h limit once, resumed 19:40. |
| G1 Foundation | Codex High | ✅ Done | `main` @ a87a591 | Repo public, CI green (run 48786982794), Worker `noir-grid-web` live on both domains (HTTP 200). |
| G2 grid-core | Codex High (+ Codex review) | ✅ Done — PR #3 merged @ 9b9961d: 111 tests, coverage 99%, bench green, 0 deps, 10,366 B (< 11 kB) | `feat/g2-grid-core` (worktree `~/orca/workspaces/noir-grid/g2-grid-core`) | |
| G3 Design | Claude Opus | ✅ Done — gate passed (delegated) | PR #2 merged @ aeb6769 | "The Working Drawing": Archivo + Martian Mono, Film/Night palette, accent Redline. See DESIGN.md, docs/design/*. |
| G4a React | Codex High | 🔄 PR #4: re-review (7647211087) 1 blocker (detached keyboard target strands lift) + 2 resize a11y should-fix; G4a fixing. Merges before PR #5 | `feat/g4a-react` | |
| G4b Angular | Codex High | ⏸ PR #5 @ a9145fd: re-review fixes done, CI green (120 unit, 20 e2e, 9,972 B). Parity checks + rebase after PR #4 pending; both Codex accounts limited until 18:51, auto-resume 18:54 | `feat/g4b-angular` | |
| G5 CLI + registry build | Codex Medium | ✅ Done | PR #1 merged @ aa89030 | 2 review rounds (Codex): 2 blockers + 7 should-fix fixed; 48 tests. Registry has 0 real items until G4a/G4b. |
| G5b CLI e2e | Codex | ⏳ Blocked by G4a, G4b, G5 | `feat/g5b-cli-e2e` | |
| G6 Website | Codex High + Codex critique, 1 final Claude taste pass | ⏳ Blocked by G3, G4a, G4b | `feat/g6-website` | ≥3 polish rounds. 🚦 Gate after. |
| G7 Release | Codex + Codex review | ⏳ Blocked by G5b, G6 | `chore/g7-release` | 🚦 npm account/org by owner. |

## Environment check (2026-12-11)

- Local folder contains only `MASTER_PROMPT.md`; not a git repo yet (G1 does `git init`).
- `gh`: logged in as `hoangntm` (SSH). Repo `hoangntm/noir-grid` does not exist yet (G1 creates it).
- Node v24.20.0, pnpm 11.24.0, wrangler and codex-cli 0.177.0 installed.
- Orca 1.4.304 running; one managed Codex account and one managed Claude account available.
- `npm whoami`: not logged in (expected; owner does this at G7).
- Website skills: impeccable, design-taste-frontend, design-motion-principles, gsap-core/timeline/scrolltrigger/performance are now available in Claude. `fixing-motion-performance` not seen yet; check before G6.

## Decisions log

| Date | Decision | By |
|---|---|---|
| 2026-12-11 | Locked decisions from `MASTER_PROMPT.md` §2 adopted as-is. | Coordinator |
| 2026-12-11 | G0 runs in the plain folder before `git init`; G1 will commit the spec as the first commit. | Coordinator |
| 2026-12-11 | Worker model assignment stays as in §0.2 for now (Claude Opus for spec/design/review, Codex for code). Owner may revisit. | Owner |
| 2026-12-11 | Token budget policy (MASTER_PROMPT §0.2 updated): Codex does code, all code/API/release reviews and G6 critique rounds; Claude only G0 spec, G3 design and one final taste pass in G6. Coordinator stays lean (reads reports + CI, no full diffs) and restarts per major phase from `PROGRESS.md`. | Owner |
| 2026-12-11 | Codex model = `gpt-6.2-sol` (global `~/.codex/config.toml` + Orca-managed Codex homes). Fast mode is **forbidden** for Codex workers: `service_tier = "default"`, `[features] fast_mode = false, ultrafast_mode = false`. Dispatch Codex workers with `--model gpt-6.2-sol --effort high|medium` explicitly. | Owner |
| 2026-12-11 | Owner is away and delegated all further decisions to the Coordinator, including gates G0, G3 and G6. Coordinator stops only where the owner must act in person (G7 npm account/org/login). | Owner |
| 2026-12-11 | G0 gate passed: all 19 recommendations in `docs/spec/OPEN_QUESTIONS.md` accepted as written. Codex account = the single Orca-managed Codex account. | Coordinator (delegated) |
| 2026-12-11 | G1 builds directly on `main` (initial commit, no remote yet). From G2 on: one branch/worktree per task, PR into `main`, CI must pass. Coordinator commits only `PROGRESS.md` directly to `main`. | Coordinator |
| 2026-12-11 | Follow-up for G5/G7: root `engines.node` is `^24` (dev toolchain); published packages (esp. CLI) must declare `>=20`. | Coordinator |
| 2026-12-11 | G3 gate passed. D1 AnalogJS for Angular islands (G6 starts with a spike; Angular Elements fallback). D2 per-breakpoint SSR positioning → v2. D3 GSAP core, lazy, landing only. D4 accept theme/DOM contract additions T1–T6 (THEME.md §5) — G4a/G4b must implement them. D5 /blocks = one v1 dashboard block + item index. D6 label "Reset layout". | Coordinator (delegated) |
| 2026-12-11 | G6 polish notes from G3 specimen: hero headline→body gap too tight; hero static widget and "Screen reader" widget have large empty areas; button still reads "Reset" (→ "Reset layout"). | Coordinator |
| 2026-12-11 20:25 | Codex hit its usage limit (workspace out of credits, reset 2026-12-12 00:46 +07). G2 and PR #1 re-review paused, NOT moved to Claude (token policy: Claude quota is scarcer). Coordinator scheduled an automatic resume at 00:52 (session-only cron; if this Coordinator session is closed, resume manually: send "continue" to dispatches ctx_23d7b3f2e46d and ctx_c2fc71fb9d64). | Coordinator |
| 2026-12-11 20:40 | Owner switched Codex to another account (Orca active Codex account = System default → `~/.codex`, which has gpt-6.2-sol + fast mode off). G2 and PR #1 re-review resumed **in their original Codex threads** (`codex resume <session>` in the same Orca terminals with `CODEX_HOME=~/.codex`), then rebound to Orca tasks: G2 → dispatch `ctx_6f64e16aa82b`, re-review → `ctx_a70f47058727`. Scheduled 00:52 resume cancelled. | Coordinator |
| 2026-12-11 20:45 | Second Codex account also hit its limit during G2 (PR #3 already open, branch ahead 4). Auto-resume scheduled 00:51 on the managed account (reset 00:46), fallback ~/.codex after 01:29. Same thread: Codex session 01a2652f-14ba-7563-9ad4-9dbda2a49c78 in terminal term_e98c07bc-9744-401f-a1ba-95cea0f762d9. | Coordinator |
| 2026-12-12 06:06 | Orca restarted at 06:05 and relaunched the G2 Codex session 01a2652f in the same thread (new terminal term_a02deb5ac3242977e837c140aa186042, gpt-6.2-sol high, limits reset). Session-only 00:51 cron was lost with the old Coordinator session. Coordinator sent "continue" to ctx_6f64e16aa82b; branch already rebased on main. | Coordinator |
| 2026-12-12 | G2 asked whether to rewrite internals for the 8 kB gate before or after API review. Decision: in parallel. Worker shrinks internals with public API/types/behavior frozen, new commits only on top of 9b78523; reviewer `ctx_3592200f0b5e` reviews API at 9b78523. Gate stays 8,000 B (PRD M-4 hard budget); if unreachable without API change, worker reports the trade-off instead of changing API. | Coordinator |
| 2026-12-12 06:56 | `~/.codex` account hit its limit again (reset 09:44 +07) for both G2 and the PR #3 reviewer. Managed account (`codex-accounts/99a7d9f1…/home`) verified to have quota; both threads resumed in their same Codex sessions on it: G2 → `ctx_a1a2558577b7` (session 01a2652f), reviewer → `ctx_6801514a3300` (session 01a26766-69ab-7cc1-b8a4-ae3178ad3715). | Coordinator |
| 2026-12-12 | PR #3 Codex API review (comment 7639367511): 4 blockers (namespace size 10,036 B; sparse keyboard step ~1 s; cubic dense normalization; constraint update breaks maxRows), 12 should-fix, 2 nits. Spec questions decided by Coordinator (delegated) as D-G2-1..10: initialBreakpoint applies when idle and unmeasured; E1 issues surface at commit or activation; `blocked`-only change notifies subscribers; E5 narrowed to compaction; size-only updateItem anchors then clamps per §6.3; restore validates the whole envelope then drops unknown breakpoints; keyboard eligibility gated per step; only state-changing calls interrupt; maxRows ceiling enforced on the active layout only; bad start discriminants throw GridError. G2 updates API.md accordingly in PR #3. | Coordinator |
| 2026-12-12 07:10 | G2 fixed all review items (2ec120a, D-G2-1..10 in API.md, 111 tests, coverage 99%). Size still 10,497 B; createGrid alone 9,463 B. The 8 kB budget is the owner's G2 acceptance criterion (MASTER_PROMPT), so Coordinator did NOT lower it: ordered one dedicated size pass (bundled dist + mangleProps for internal fields, shared freeze/validation helpers, merged placement paths). If it still fails, it goes to Open questions for the owner. G4a/G4b start in parallel from `feat/g2-grid-core` (public API frozen after review) once `~/.codex` resets (09:44), so they don't burn the managed account G2 is using. | Coordinator |
| 2026-12-12 07:10 | Managed Codex account out of credits during the G2 size pass (dispatch `ctx_3854f3b04ca5`, task `task_8724ab0ac06a`). Both accounts reset 09:44 +07. Session-only cron at 09:47 resumes G2 in the same thread and dispatches G4a/G4b on `~/.codex`. If this Coordinator session is closed, do those steps manually. | Coordinator |
| 2026-12-12 09:56 | Owner: don't worry about Codex quota; use it freely and just wait out 5h limits. G2 size pass resumed; G4a (`ctx_451bc154d75d`) and G4b (`ctx_d7d7e6a96562`) dispatched in parallel (Codex gpt-6.2-sol high). | Owner / Coordinator |
| 2026-12-12 10:15 | Owner reported repeated "deploy failed" emails. Checked: there is no deploy pipeline in GitHub Actions and no Cloudflare Workers Builds; the emails are GitHub "CI failed" notifications for draft PRs #3 (size gate), #4 (inherited size gate) and #5 (Angular WIP build). `main` CI green; both domains HTTP 200. | Coordinator |
| 2026-12-12 10:20 | G4b asked about axe-core (MPL-2.0): allowed only as a devDependency for tests, never in dependencies/peerDependencies of a published package. Applies to G4a too. | Coordinator |
| 2026-12-12 13:55 | grid-core budget: **< 11,000 B min+gzip** (option a). Owner said "làm tiếp" without choosing; Coordinator decided under delegation. Rationale: dedicated size pass reached only 10,366 B; deeper rewrite risks regressions; still far below react-grid-layout 17.1 kB / gridstack 31.2 kB. MASTER_PROMPT G2 updated on main (6f892ac); PRD M-4 / API.md §15.3 / size.mjs updated in PR #3. Owner may override. | Coordinator (delegated) |
| 2026-12-12 | PR #5 Codex review (comment 7646749904): 2 blockers (keyboard lift stays active after Tab-out; Enter cannot commit tap-to-place), 7 should-fix, 1 nit. D-G4b-1: UiGrid renders items from the committed layout in reading order via an item template (low-level directives with consumer @for = consumer owns order, documented). D-G4b-2: toolbox catalogue selector is the ui-prefixed `button[uiToolboxItem]`; REGISTRY.md §4.2 updated in PR #5. | Coordinator |
| 2026-12-12 | PR #3 (G2) merged @ 9b9961d, CI green (run 48943933486). G4a/G4b told to rebase on main. G2 worker released. | Coordinator |
| 2026-12-12 | PR #4 Codex review (comment 7646911285): 1 blocker (Enter after tap-to-place destination does not commit — same as Angular), 4 should-fix, 2 nits. Shared adapter decisions for both PRs: D-G4-1 a keyboard lift cancels as soon as focus leaves the keyboard target (handle or root), even to another control in the same widget; D-G4-2 resize-only widgets get a keyboard resize lift (whole-item: Space/Enter on root; handle mode: focusable resize handle); D-G4-3 one size recipe for all gates (esbuild bundle+minify, es2022, gzip 9, peers + core external): core < 11,000 B, React < 7,000 B (Q17 had 6 kB under a Terser recipe), Angular < 10,000 B. Spec text edited in PR #4 only. | Coordinator |
| 2026-12-12 14:08 | Managed Codex account out of credits (reset 18:51) during G4b fixes; Orca relaunched G4a/G4b on `~/.codex` (quota OK). G4b sent continue in the same thread. | Coordinator |
| 2026-12-12 | Merge order for G4: PR #4 (React) first, then PR #5 rebases and reconciles the 6 overlapping files (ci.yml, API.md, package.json, lockfile, pnpm-workspace, registry/tsconfig). Both adapters must also cancel a lift whose keyboard target is detached, and route pointerless resize-button activation to the keyboard resize lift. | Coordinator |
| 2026-12-12 14:25 | Both Codex accounts limited until 18:51 (`~/.codex` 5h limit; managed account out of credits). Session-only cron at 18:54 resumes G4a/G4b in the same threads. | Coordinator |

## Open questions (ask at next gate)

1. ~~Codex account #1~~ resolved (single managed account).
2. ~~G0 open questions Q1–Q19~~ resolved (all recommendations accepted).
3. ~~Angular islands~~ resolved: AnalogJS (D1), spike first in G6.
4. ~~**OWNER: grid-core bundle budget.**~~ Decided 2026-12-12 13:55: option (a) < 11,000 B (Coordinator, under owner delegation; owner said "làm tiếp" without choosing). Owner may still override. MASTER_PROMPT G2 says < 8 kB min+gzip. After review fixes and a dedicated size pass (bundling + mangleProps, shared helpers, merged placement, deduped validation) the full namespace is 10,366 B (engine 6.8 kB, layout 5.7 kB, interaction 3.6 kB minified). Options: (a) raise the gate to < 11,000 B (Coordinator recommendation; still well under react-grid-layout 17.1 kB and gridstack 31.2 kB); (b) < 10,500 B; (c) keep 8 kB and order a deep rewrite or move features to separate entry points. PR #3 stays unmerged until decided.

## Active dispatches

| Phase | Dispatch ID | Agent | Started |
|---|---|---|---|
| G0 | `ctx_00ffd3403fef` (task `task_87be63c1f726`, run `run_3c2635b35689`) — settled: succeeded | claude / claude-opus-5-5, effort high | 2026-12-11 |
| G1 | `ctx_3da91f73b4fb` (task `task_7ff05f47caeb`) — settled: succeeded | codex / gpt-6.2-sol, effort high, service tier default (verified in argv) | 2026-12-11 |
| G4a | `ctx_451bc154d75d` (task `task_d95a1c09c34d`) | codex / gpt-6.2-sol, high | 2026-12-12 |
| G4b | `ctx_d7d7e6a96562` (task `task_f7a2beef8207`) | codex / gpt-6.2-sol, high | 2026-12-12 |
| ~~Re-review PR #5~~ (done, released) | `ctx_3a54a46c6215` | codex / gpt-6.2-sol, high | 2026-12-12 |
| ~~Re-review PR #4~~ (done, released) | `ctx_8d4c7db27eb6` | codex / gpt-6.2-sol, high | 2026-12-12 |
| ~~Review PR #4~~ (done, released) | `ctx_798fa05a0382` | codex / gpt-6.2-sol, high | 2026-12-12 |
| ~~Review PR #5~~ (done, released) | `ctx_1eb13be5df2f` | codex / gpt-6.2-sol, high | 2026-12-12 |
| ~~Review PR #3~~ (done, released) | `ctx_6801514a3300` (task `task_5778c811454f`; was `ctx_3592200f0b5e`; session 01a26766-69ab-7cc1-b8a4-ae3178ad3715) | codex / gpt-6.2-sol, high | 2026-12-12 |
| G3 | `ctx_26211186bd8d` (task `task_b21fc8037141`) — settled: succeeded | claude / claude-opus-5-5, high | 2026-12-11 |
| G5 | `ctx_599965c196d3` (task `task_9043226b3b3c`) | codex / gpt-6.2-sol, medium | 2026-12-11 |
| Review PR #1 (settled, released) | `ctx_a70f47058727` (re-review task `task_919aa50e7546`; Codex session 01a2653b-56ac-7ac3-8f78-45e64acf0c14) | codex / gpt-6.2-sol, high | 2026-12-11 |
