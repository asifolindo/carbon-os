# CARBON OS — Project Status & Execution Log

## Current Status
- **Status**: **COMPLETE — Multi-User Web App + Installable PWA Ready for Global Deployment**
- **Live Local Servers**:
  - Backend Web API: `http://localhost:5120` (ASP.NET Core 10 + EF Core 10 + SQL Server 2025 LocalDB `CarbonLearningOS`)
  - Frontend Web UI: `http://localhost:5173` (React 19 + TypeScript + Vite + PWA + Three.js PBR WebGL)

## Completed Milestones
- [x] **Multi-User Authentication & Tenant Isolation**:
  - `AppUser` entity, PBKDF2 password hashing, HMAC-SHA256 JWT Bearer auth (`AuthController`, `CarbonBearerAuthHandler`), and EF Core Global Query Filters (`UserId` isolation across all 21 tenant entities).
  - [AuthPage.tsx](file:///d:/CARBON%20OS/frontend/src/pages/AuthPage.tsx) with Sign In, Create Account + **Starter Curriculum Picker** (`.NET Full-Stack`, `React & TypeScript`, `DSA & Interviews`, or `Start Blank` with zero fake demo activity), plus 1-click **Try Interactive Demo Workspace**.
- [x] **Installable PWA**:
  - Added [manifest.webmanifest](file:///d:/CARBON%20OS/frontend/public/manifest.webmanifest), [sw.js](file:///d:/CARBON%20OS/frontend/public/sw.js), iOS/Android meta tags in [index.html](file:///d:/CARBON%20OS/frontend/index.html), and a dynamic **Install** button in [AppShell.tsx](file:///d:/CARBON%20OS/frontend/src/components/layout/AppShell.tsx) when `beforeinstallprompt` fires.
- [x] **Curriculum-Agnostic `shortest_path()` Hive Mind**:
  - [HiveMindPage.tsx](file:///d:/CARBON%20OS/frontend/src/pages/HiveMindPage.tsx) auto-computes clean left-to-right topological constellation coordinates for any custom or starter curriculum.
- [x] **Cloud & Docker Deployment Packaging**:
  - Added [backend/Dockerfile](file:///d:/CARBON%20OS/backend/Dockerfile), [frontend/Dockerfile](file:///d:/CARBON%20OS/frontend/Dockerfile), [frontend/nginx.conf](file:///d:/CARBON%20OS/frontend/nginx.conf), [frontend/.env.example](file:///d:/CARBON%20OS/frontend/.env.example), and [DEPLOYMENT.md](file:///d:/CARBON%20OS/DEPLOYMENT.md).
- [x] **8 Core Spaces & Cross-Module Features**:
  - `Home`, `Timer` (prompt-first), `Roadmap` (with Future Backlog), `Topics` (`shortest_path()` Hive Mind + `Have Problems` status & filter), `Analytics` (Codeforces-style heatmap & daily descending topic breakdown), `Notebook`, `Review`, and `Projects` (live GitHub Repo Sync & issue import).
- [x] **Live Production Cloud Deployment**:
  - Render Docker Backend + Neon Serverless PostgreSQL (`Npgsql` + UTC `DateTime` normalization + full tenant query filters) + Vercel SPA/PWA frontend.
- [x] **Mobile 60fps UX & Zero-Latency Timer Overhaul**:
  - Native mobile inertia scrolling, 5-tab floating mobile bottom dock, Pomodoro phase-transition confirmation modals + audio chime, floating cross-tab countdown widget, strict `00:00` countdown cap, and `0ms` optimistic pause/resume.
- [x] **Daylight Studio Default Theme & Clear-Glass Hourglass Physics**:
  - Architectural Daylight default theme (`data-theme="light"`, frosted translucent white glass surfaces, WCAG jewel-teal accents, 1-click top-bar Sun/Moon toggle).
  - Pure clear borosilicate glass hourglass (`transmission: 0.98`, `IOR 1.515`, zero bloom/glitter) in a sunlit 3-pane studio window + negative-fill Fresnel reflection setup, brushed silver-aluminum & matte graphite frame, volume-conserving matte volcanic black-basalt sand physics (funnel drain, $g$-accelerated stream, 34° repose cone & avalanche), and scroll-driven 80+ curved 3D shard shatter & scroll-up time-reversal reassembly.

## Exact Commands to Start Locally
```powershell
powershell -ExecutionPolicy Bypass -File "d:\CARBON OS\start-carbon-os.ps1"
```
Then open **`http://localhost:5173`** in your browser.
