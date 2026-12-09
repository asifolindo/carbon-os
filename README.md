# CARBON OS — Personal Learning Operating System

**Carbon OS** is a local-first, full-stack Personal Learning Operating System built with **ASP.NET Core 10, Entity Framework Core, SQL Server, React 19, TypeScript, and Three.js PBR WebGL**.

Every module operates around **one central `Topic` source of truth** persisted in **Microsoft SQL Server** — connecting your roadmap, prompt-driven focus timer, `shortest_path()` Hive Mind constellation, daily & monthly Codeforces-style analytics, own-words journal, spaced recall, and GitHub-linked Kanban projects.

---

## 8 Core Workspaces

1. **Home (`/`)** — Focused 3-stage command center: **Up Next** topic launcher, **Today's Action Queue** (*Due Recalls*, *Weak Spots & Have Problems*, *Active Build*), and Sector Velocity over a scroll-choreographed 3D PBR Carbon Neural Core.
2. **Timer (`/timer`) + Global `Focus` Pill** — Asks *"What topic or activity are you studying?"* on start, persists via server UTC timestamps across reloads/restarts, and logs completed sessions automatically to topic totals and daily analytics.
3. **Roadmap (`/roadmap`)** — Ordered **Learning Paths**, a dedicated **Future Learning Backlog** (*plan upcoming technologies & topics you want to learn next*), and the full 8-Sector Hierarchy.
4. **Topics (`/topics`)** —
   - **Hive Mind Constellation**: Left-to-right `shortest_path()` milestone map (`YOU` → `GOAL`) with track switcher pills, hollow-ring secondary webs, and **direct 1-click navigation to any topic**.
   - **All Topics & Status Filter**: 1-click inline status updates (**`Not Started`**, **`Learning`**, **`Have Problems`**, **`Needs Practice`**, **`Revision Due`**, **`Mastered`**) and instant status filter pills.
5. **Analytics (`/analytics`)** —
   - **Codeforces-Style 12-Month Matrix & Focused Monthly Calendar Heatmap** (click any day cell to inspect that date).
   - **Daily Topic Breakdown**: All topics and activities studied on the selected day **ordered descending by time spent** with share-of-day bars and session notes.
   - **Smart Focus Insights**: *Peak Focus Window*, *Focus Efficiency Score*, *Stuck / Neglected Priority Alerts*, volume charts, and Learning Goals.
6. **Notebook (`/notebook`)** — Unified **Knowledge Journal** (structured & freeform Markdown + non-destructive Version History) and **Vault** (Code Snippets, Saved Resources, Doubt Tracker, Changelog).
7. **Review (`/review`)** — Unified **Due Spaced Recalls** (`1, 3, 7, 14, 30` day adaptive intervals) and **8-Mode Practice, Quizzes & Flashcards**.
8. **Projects (`/projects`)** — Portfolio projects, 3-column **Kanban board**, `Applied / Practiced / Studied` topic links, and **Live GitHub Repository Sync** (recent commits, stars/forks/language, 1-click **Import Open Issues → Kanban**, plus optional Personal Access Token in **Settings** for private repos).

---

## Quick Start (Local Development)

### 1. Start SQL Server LocalDB & Backend API (`http://localhost:5120`)

```powershell
sqllocaldb start MSSQLLocalDB
cd "d:\CARBON OS"
dotnet run --project backend/CarbonOS.Api/CarbonOS.Api.csproj --urls http://localhost:5120
```

### 2. Run the React + TypeScript Frontend (`http://localhost:5173`)

```powershell
cd "d:\CARBON OS\frontend"
npm.cmd install
npm.cmd run dev
```

Or launch everything in one step via `powershell -ExecutionPolicy Bypass -File "d:\CARBON OS\start-carbon-os.ps1"`, then open **`http://localhost:5173`**.

---

## Running Automated Tests

```powershell
# Backend domain + SQL Server LocalDB integration tests (xUnit)
dotnet test backend/CarbonOS.Tests/CarbonOS.Tests.csproj

# Frontend unit tests & production TypeScript bundle
npm.cmd --prefix frontend run test
npm.cmd --prefix frontend run build

# Real-browser Playwright E2E verification
npm.cmd --prefix frontend run test:e2e
```

---

## Documentation Index

- [ARCHITECTURE.md](ARCHITECTURE.md) — System design, module boundaries, and global SaaS / AI Feynman Tutor extensibility roadmap.
- [DATABASE.md](DATABASE.md) — Relational schema, foreign key rules, migrations, and backup/restore procedures.
- [TESTING.md](TESTING.md) — Automated test suites and browser verification results.
- [PROJECT_STATUS.md](PROJECT_STATUS.md) — Execution log and quick-resume commands.
# carbon-os
# CARBONOS
