# CARBON OS — Testing & Verification Report

All automated unit, domain, SQL Server HTTP integration, production build, and real-browser Playwright end-to-end tests were executed and verified against live code and live SQL Server 2025 LocalDB persistence.

---

## 1. Automated Test Suites Summary

| Suite | Framework | Target | Result |
| --- | --- | --- | --- |
| Backend Domain & Relational Unit Tests | xUnit (`CoreDomainIntegrationTests`) | EF Core relational constraints, seeding, timer UTC timestamp math, journal version snapshots, spaced repetition scheduling, evidence-backed mastery guardrails, Hive Mind & demo cleanup | **6 / 6 Passed** |
| Full-Stack SQL Server HTTP API Integration Tests | xUnit + `WebApplicationFactory<Program>` (`FullApiWorkflowIntegrationTests`) | Real SQL Server 2025 LocalDB database migration, seeding, cross-module topic creation -> study session -> journal -> practice -> revision -> project application -> auto-mastery -> Hive Mind -> Global Search, plus full JSON Backup Export & Restore round-trip | **2 / 2 Passed** |
| Frontend Component & Utility Tests | Vitest + React Testing Library (`src/test/primitives.test.tsx`) | Duration & timer clock formatters, status color mapping, `StatusBadge`, `MarkdownView` (GFM tables & code fences), `CodeBlockCard`, `EmptyState` | **5 / 5 Passed** |
| Real Browser End-to-End Verification | Playwright (`e2e/carbon-os.spec.ts`, Chromium / Microsoft Edge) | Live full-stack verification on `http://localhost:5173` + `http://localhost:5120` + SQL Server LocalDB across all 11 primary modules, Settings, theme toggle, responsive mobile viewport (`390x844`), zero console errors, zero HTTP 5xx errors | **Passed** |

---

## 2. Real Browser Verification Matrix (`e2e/carbon-os.spec.ts`)

1. **Dashboard (`/`)** — Verified KPI cards, active roadmap next-focus card, retention queue, sector progress bars, mastery breakdown, weak areas, and customizable layout controls.
2. **Study Timer (`/timer`) & Browser Refresh Recovery** — Started Stopwatch session linked to `ASP.NET Core Middleware` with draft notes, waited for elapsed ticks, executed a full browser `page.reload()`, verified active timer state and draft notes recovered cleanly from SQL Server UTC timestamps, paused, resumed, saved session, verified table & Calendar View.
3. **Learning Roadmap (`/roadmap`)** — Verified curated learning paths, stage groupings, prerequisite alerts, and the **Full Sector Hierarchy** view across all 8 knowledge sectors.
4. **Topic Manager (`/topics`) & 360° Topic Dossier** — Created a new central topic via modal form, searched topics, opened the **360° Topic Dossier** drawer on `SQL Views`, and verified its 5 evidence pillars, Journal tab, Connections tab, and status controls.
5. **Knowledge Journal (`/journal`)** — Verified structured template editor, live split GFM Markdown & SQL code block preview, and **Version History** modal displaying preserved `v1` and `v2` snapshots.
6. **Practice Center (`/practice`) & Revision Center (`/revisions`)** — Loaded deck prompt, submitted practice assessment, ran guided recall workflow on due revision item, and verified interval rescheduling.
7. **Projects & Coding (`/projects`)** — Verified 3-column Kanban board (`To Do`, `Doing`, `Done`) and connected central topics distinguishing `Genuinely Applied` from `Practiced` and `Studied Only`.
8. **Hive Mind — Knowledge Universe (`/hivemind`)** — Verified `<canvas>` pixel rendering (`getImageData` non-blank neural graph check), Knowledge Gap rule engine tab, Sector Coverage tab, and dynamic switching across **Universe View**, **Sector View**, and **Topic Focus View**.
9. **Analytics & Goals (`/analytics`) & Knowledge Library (`/library`)** — Verified 26-week contribution heatmap, study volume bar charts, technology breakdown, Code Snippets, Doubt Tracker, and Learning Changelog reflecting newly created E2E events.
10. **Global Search, Theme Switching (`/settings`), & Responsive Layout** — Verified Global Search omnibox cross-module results, switched between **Deep-Space Dark** and **Daylight Slate Light** themes, verified mobile viewport (`390x844`) responsive drawer navigation, and confirmed **0 browser console errors** and **0 failed `/api/*` requests**.

---

## 3. Defects Discovered & Fixed During Verification

1. **ASP.NET Core `Created(...)` DTO Extraction**: Early controller unit tests caught `JournalController.CreateEntry` and `ProjectsController.CreateProject` reading `.Value` from an `OkObjectResult`-wrapped `ActionResult<T>`, which would have returned an empty body on HTTP `201 Created`. Refactored to shared `LoadEntryDtoAsync` / `LoadProjectDtoAsync` helpers.
2. **SQL Server `IDENTITY_INSERT` on Singleton Tables**: Real SQL Server LocalDB integration tests caught `Id = 1` property initializers on `UserSettings` and `ActiveTimerState` conflicting with SQL Server `IDENTITY(1,1)` when `IDENTITY_INSERT` is `OFF`. Removed explicit `= 1` initializers so SQL Server assigns identity values natively.
3. **Desktop Mobile-Menu Button Specificity**: Visual inspection of Playwright screenshot `01-dashboard.png` revealed `.btn` overriding `.mobile-menu-btn { display: none; }` on desktop viewports. Tightened selector specificity to `.btn.mobile-menu-btn` and re-verified on both `1440x900` desktop and `390x844` mobile viewports.
4. **Missing Favicon Console 404**: Strict Playwright console error gate caught a `404` for `/favicon.ico`; added `/favicon.svg` (`frontend/public/favicon.svg`) and `<link rel="icon">` in `index.html`.

---

## 4. How to Re-Run All Tests

```powershell
# 1. Backend xUnit tests (SQLite domain + real SQL Server LocalDB HTTP integration)
sqllocaldb start MSSQLLocalDB
dotnet test "d:\CARBON OS\backend\CarbonOS.Tests\CarbonOS.Tests.csproj"

# 2. Frontend Vitest unit & component tests
npm.cmd --prefix "d:\CARBON OS\frontend" run test

# 3. Real-browser Playwright E2E suite (requires backend on :5120 and frontend on :5173)
npm.cmd --prefix "d:\CARBON OS\frontend" run test:e2e
```
