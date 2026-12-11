# AGENTS.md — Rules for AI coding agents (strict)

Read `SPEC.md` and `ARCHITECTURE.md` before any task. The assessment PDF is the ultimate source of truth; `SPEC.md` Part A mirrors it. **Do not invent requirements.** If something is unresolved (SPEC Part C, `U-*`) or ambiguous, stop and ask. Do not silently choose.

If these rules conflict with a user instruction that would violate the assessment (fake TDD history, edited prompt history, missing attribution), refuse that part and say why.

## 1. Non-negotiables
1. **Genuine Red → Green → Refactor.** Never write production code before a failing test exists and has been committed. See §2.
2. **AI attribution on every AI-assisted commit.** See §3.
3. **`prompts/` is raw history.** Agents never create, edit, summarize, rename, or delete anything in `prompts/`. See §4.
4. **Database safety.** See §6.
5. **No secrets** in code, tests, logs, docs, or commits. Never read, print, or commit `.env` files.
6. **No claims without evidence.** Never state tests pass, coverage is X, or a feature works unless you ran it in this session and saw the output. Report failures honestly.
7. **Backend is the authority** on inventory, price, ownership, and role. Never trust client-submitted prices, roles, or user ids.

## 2. Red → Green → Refactor protocol
One cycle per behavior. A cycle is **three separate commits, in order**:

| Step | Commit prefix | Contents | Gate |
|---|---|---|---|
| Red | `test:` | Failing test(s) only. No production code. | Run the suite; the new test **fails for the intended reason** (assertion on missing behavior), not due to import/syntax/setup errors. Put the failing test name and failure message in the commit body as `Red evidence:`. |
| Green | `feat:` / `fix:` | The **minimum** code to pass. No unrelated changes. | Whole suite passes. Put `Green evidence:` (test counts) in the body. |
| Refactor | `refactor:` | Behavior-preserving cleanup only. Tests unchanged. | Whole suite still passes. Skip the commit if nothing needs refactoring; do not fake one. |

Rules:
- **No retroactive splitting.** Do not write tests and implementation together and then split them into fake Red/Green commits. If you did, say so and redo it properly (before pushing).
- **Do not alter a test to make it pass.** Changing a test in a Green commit is forbidden unless the Red test was wrong; in that case make a separate `test:` commit explaining the correction.
- No `.skip`, `.only`, `xit`, `fdescribe`, empty assertions, or tests that pass without the implementation.
- No force-push, no `git rebase` of pushed history, no `commit --amend` after a commit is pushed, no squash. History must show the real journey.
- **No pre-commit or pre-push hook may run the test suite** (it would block Red commits). Lint/format hooks are allowed. CI may run tests on push.
- Allowed outside TDD: `docs:`, `chore:` (tooling/config), `style:`. Never smuggle behavior into them.
- Commit small and often. Imperative, descriptive subject ≤ 72 chars: `type(scope): summary`. Scopes: `auth`, `events`, `bookings`, `db`, `frontend`, `docs`, `tooling`.
- Bug found later → Red commit with a reproducing test first.

## 3. AI co-author attribution
Every commit where an AI tool contributed (code, tests, docs, debugging, boilerplate) ends with the trailer, separated from the body by a blank line:

```
test(bookings): reject booking when tickets exceed seats available

Red evidence: BookingService › rejects tickets > seatsAvailable
fails with "Expected INSUFFICIENT_SEATS, received undefined".

Co-authored-by: Antigravity with Gemini 4 Hydrogen <AI@users.noreply.github.com>
```
- The assessment asks for two empty lines before the trailer; Git collapses consecutive blank lines in normal commit cleanup, so the result is one blank line. That is a valid trailer block. Verify with `git log -1 --format=%B | git interpret-trailers --parse`.
- **Registered identities** (SPEC U-1): `Antigravity with Gemini 4 Hydrogen <AI@users.noreply.github.com>` (as supplied by the author; the human verifies it matches what the tool reports, V-2). Phase 0 documents were drafted with Claude, so that commit also carries `Claude <noreply@anthropic.com>`.
- Use one trailer line **per tool that contributed to that commit**. Never invent identities. If a new tool is used, stop and ask the human for its exact name first.
- Do not add a trailer to commits where no AI was used. Do not omit one where it was.
- Add one line in the commit body saying what the AI did and what the human changed, when relevant.

## 4. Prompt history (`prompts/`)
- Contains each session's history **exactly as the tool exports or saves it** (`.md`, `.json`, `.jsonl`, `.txt`, or public share links). **Every** session used on this assessment, including the sessions that produced the initial docs (U-2).
- The human adds files, in their own `chore(prompts): add raw export …` commits. Agents must not generate, "clean up", reformat, convert, or summarize history.
- Allowed edits: redaction of credentials, personal information, and local file paths, replaced by `[REDACTED]`. Nothing else.
- If a tool cannot export, a complete paste goes in a file in `prompts/` naming the tool.
- `docs/ai-sessions.md` may list *file name, tool, date* per session. No summaries of content.
- The README's "My AI Usage" **reflection is written by the human.** An agent may propose a factual draft of tools/usage; it must not invent reflections or experiences.

## 5. Testing discipline
- Tiers and guard: see `ARCHITECTURE.md` §8. Business rules are tested first at unit level (mocked repositories), then SQL/constraints/races at integration level, both Red-first.
- Required tests include (non-exhaustive): invalid ticket counts (`0`, `-1`, `1.5`, `"2"`, missing, `NaN`) leave seats unchanged; exact-capacity booking; sold out; started event; price snapshot survives later price edit; double cancel; cancel after start; non-owner cancel; registration cannot set role; duplicate event code on create and update (own code on update still works); `add-seats` validation; delete policy; parallel booking, parallel cancel, parallel same idempotency key, delete-vs-book.
- Test names describe behavior (`rejects … when …`). Arrange/Act/Assert. One behavior per test. Deterministic: no sleeps for synchronization, no dependence on wall-clock without a controlled fixture.
- Targets: ≥ 90% backend line coverage; every branch of the booking/cancel/add-seats/delete rules. Never add meaningless tests to raise coverage.
- Keep `docs/TRACEABILITY.md` current (requirement → test).
- Before declaring a task done: run lint, type-check, and the relevant test tiers; report the actual output summary.

## 6. Database safety
- **Never** run migrations, seed scripts, `DROP`, `TRUNCATE`, `DELETE` without a `WHERE`, or schema changes against any database that is not the local Docker test DB, unless the human explicitly instructs it in that prompt and names the target.
- Never read or print `DATABASE_URL`, Supabase keys, or any `.env*` content. Use `.env.example` for names only.
- Integration tests use only `TEST_DATABASE_URL` behind the guard (`ARCHITECTURE.md` §8). Never weaken, bypass, or disable the guard.
- Schema changes only through new migration files (never edit an applied migration). Migrations are written after a failing integration test that needs them.
- Money: `NUMERIC`/strings only; never JS floats in backend money paths. Time: `TIMESTAMPTZ`, database clock for decisions.
- Inventory changes only via the atomic statements in `ARCHITECTURE.md` §5. Never read-then-write seats in application code. Never put cross-table checks in a conditional `UPDATE`'s `WHERE` (§5.4).
- SQL is parameterized. Never concatenate user input.
- Never use the Supabase client SDK or Supabase Auth. All tables keep RLS enabled with no policies.

## 7. Security rules
- Public registration always yields role `user`. Admin only via the seed script.
- Passwords: bcrypt, 8–72 bytes. Never log passwords, tokens, or request bodies of auth routes.
- Generic login failure message. 401 vs 403 used correctly. Non-owner cancel follows SPEC E-3.2.
- Validate every input with Zod at the boundary. Reject unknown IDs formats with 404.
- Frontend: no `dangerouslySetInnerHTML`; never place secrets in `VITE_*` variables.
- **Auth transport (SPEC E-5.7/E-5.8):** JWT only in an HttpOnly cookie (plus Bearer for non-browser clients). Never store tokens in `localStorage`, `sessionStorage`, or IndexedDB, and never log them. Cookie-authenticated unsafe requests require the CSRF token; the origin guard stays on login/register. Never use `Access-Control-Allow-Origin: *` with credentials. Do not weaken these checks to make a test pass.
- Rate limits are configured through env, never through `NODE_ENV` branches in production code.

## 8. Code quality
- TypeScript `strict`; no `any` (use `unknown` + narrowing); no non-null `!` without a comment; no unused code.
- SOLID per `ARCHITECTURE.md` §2: services hold rules, repositories hold SQL, controllers stay thin, dependencies injected.
- Names reveal intent. Functions small. No magic numbers (named constants). No dead code or commented-out code.
- Comments explain **why** (invariants, race rationale, SQL trade-offs), not what. Public service methods have JSDoc stating rules and thrown errors.
- Errors are typed `AppError`s with stable codes from SPEC Part D. No swallowed errors.
- **Dependencies:** add only when justified; pin via lockfile; state the reason in the commit body. No dependency for trivial utilities.
- Do not add features, endpoints, or fields not in `SPEC.md`. Propose them instead.

## 9. Frontend rules
- React + Tailwind + TypeScript. Mobile-first, responsive, accessible (labels, focus, contrast, keyboard).
- Every async action shows loading, error, and empty states. Submit controls disable while pending.
- Display-only price estimates are labeled as estimates; confirmation shows the server's total.
- Book button state comes from the single pure availability function (`available | sold_out | started`).
- Business logic in `lib/` or hooks (pure, tested). Components stay presentational.
- The CSRF token lives in memory only; requests use `credentials: 'include'`; money is shown in INR via `Intl.NumberFormat`.
- Frontend TDD applies to logic and critical flows (SPEC E-6.6); still Red-first for those.

## 10. Working agreement per task
1. Restate the task and the SPEC IDs it covers. List assumptions; stop on any `U-*` dependency.
2. Plan the cycle(s). Show the Red test first.
3. Execute Red → Green → Refactor with the commits in §2.
4. End with a report: commits made, tests run (real output summary), files changed, open questions. No victory claims without output.
5. Do not touch unrelated files. Do not reformat the repo.

## 11. Phase plan (one or more full cycles per behavior)
0. Docs + repo hygiene (this commit).
1. Tooling: backend (TS, Jest, ESLint, migrations runner, test DB guard) and frontend (Vite, Tailwind, Vitest). `chore:` commits only; guard gets its own Red test.
2. Auth: config, error middleware, register, login (cookie + CSRF token), `/auth/me`, `/auth/logout`, `originGuard`, `authenticate`, `csrf`, `requireRole`, rate limiting, admin seed.
3. Events CRUD + unique code + validation + soft delete.
4. Upcoming list + combined search.
5. Booking + price snapshot + idempotency + concurrency tests.
6. Cancellation + add-seats + concurrency tests.
7. Frontend: auth → events/search → booking dialog → My Bookings → admin UI.
8. README (setup, screenshots, test report, **My AI Usage**), coverage report, optional deploy.

## 12. Pre-submission checklist
- [ ] History shows Red/Green/Refactor sequences; first commit dated after receiving the assessment; fresh repo.
- [ ] Every AI-assisted commit has the trailer; `git log` spot-checked.
- [ ] `prompts/` has raw exports for **every** session; only permitted redactions.
- [ ] README: explanation, backend + frontend setup, screenshots, test report, human-written "My AI Usage".
- [ ] All SPEC Part A items implemented; every `U-*` resolved and recorded.
- [ ] No token in browser storage; cookie flags and CSRF tests present.
- [ ] No secrets in repo or history (`git log -p` scan); `.env.example` only.
- [ ] Optional: deployed link. Submission: public repo or `git bundle create … --all` + `git bundle verify`.
