# CARBON OS — Architecture & Technical Design

## 1. High-Level System Architecture

Carbon OS follows a clean, local-first client-server architecture with strict separation between UI presentation, REST API contracts, domain services, and relational persistence:

```
┌───────────────────────────────────────────────────────────────────────────┐
│                    React 19 + TypeScript + Vite SPA                       │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐ ┌──────────────┐  │
│  │  AppShell &  │ │ 11 Learning  │ │ Hive Mind 2D     │ │ 360° Topic   │  │
│  │  Global Ctx  │ │ Module Pages │ │ d3-force Canvas  │ │ Dossier      │  │
│  └──────┬───────┘ └──────┬───────┘ └────────┬─────────┘ └──────┬───────┘  │
│         └────────────────┴─────────┬────────┴──────────────────┘          │
│                           Typed API Client (/api/*)                       │
└────────────────────────────────────┼──────────────────────────────────────┘
                                     │ HTTP / JSON (DTO Contracts)
┌────────────────────────────────────▼──────────────────────────────────────┐
│                     ASP.NET Core 10.0 Web API Backend                     │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │                 GlobalExceptionMiddleware (RFC-style JSON)          │  │
│  └─────────────────────────────────┬───────────────────────────────────┘  │
│  ┌──────────────┐ ┌────────────────▼─┐ ┌──────────────┐ ┌──────────────┐  │
│  │ Hierarchy &  │ │ Timer, Journal,  │ │ HiveMind &   │ │ Settings &   │  │
│  │ Topics Ctrl  │ │ Practice, Rev    │ │ Analytics    │ │ Backup Ctrl  │  │
│  └──────┬───────┘ └────────┬─────────┘ └──────┬───────┘ └──────┬───────┘  │
│  ┌──────▼──────────────────▼──────────────────▼────────────────▼───────┐  │
│  │ Domain Services: TopicIntelligenceService • SpacedRepetitionService │  │
│  │ StudyTimerService • DataManagementService • ChangelogService        │  │
│  └─────────────────────────────────┬───────────────────────────────────┘  │
│                         Entity Framework Core 10                          │
└────────────────────────────────────┼──────────────────────────────────────┘
                                     │ T-SQL / Migrations
┌────────────────────────────────────▼──────────────────────────────────────┐
│               Microsoft SQL Server (LocalDB / SQL Server)                 │
│             Single Normalized Schema — Central `Topics` Identity          │
└───────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Core Architectural Principles

### 2.1 Single Central `Topic` Source of Truth
Every module in Carbon OS references the same `Topics` table via foreign keys:
- Adding a topic to multiple `LearningPaths` creates lightweight `LearningPathTopics` join rows—never duplicated `Topic` rows.
- Completing or editing a `StudySession` recalculates `Topic.ActualStudyMinutes` deterministically from `SessionTopics`.
- Opening any topic in the **360° Topic Dossier** aggregates its live roadmap status, 5-pillar mastery evidence, study sessions, journal entries, practice attempts, spaced repetition schedule, linked projects, library items, and Hive Mind relationships.
- The **Hive Mind** graph queries `Topics` and `TopicRelationships` directly—there is no secondary graph store that could drift out of sync.

### 2.2 Evidence-Backed Mastery vs. Manual Override
`TopicIntelligenceService` evaluates five objective evidence pillars (`20%` each):
1. **Tracked Study Time** (`ActualStudyMinutes >= 15`)
2. **Personal Understanding** (Knowledge Journal explanation in own words with self-evaluation `>= 3`)
3. **Practice Verification** (`Passed` practice record or high confidence without a recent failure)
4. **Retention / Recall** (Completed spaced repetition recall `>= 3` with zero overdue backlog)
5. **Practical Application** (Linked to a project or coding exercise as `Applied` or `Practiced`)

Attempting to mark an unstudied topic as `Mastered` is rejected by validation unless the user explicitly opts into a **Manual Status Override** (`IsManualStatusOverride = true` with optional reason), keeping measured mastery clearly distinguished from manual assertions.

### 2.3 Drift-Free Persisted Study Timer
`ActiveTimerState` persists `StartedAtUtc`, `LastResumedAtUtc`, `AccumulatedStudySeconds`, and `AccumulatedBreakSeconds` in SQL Server.
- Elapsed time while running is calculated as `AccumulatedStudySeconds + (UtcNow - LastResumedAtUtc)`.
- Refreshing the browser, backgrounding the tab, or restarting the frontend/backend recovers the exact elapsed time with zero cumulative `setInterval` drift and prevents duplicate concurrent sessions.

### 2.4 Non-Destructive Knowledge Journal Versioning
Every `JournalEntry` maintains immutable `JournalVersion` snapshots (`SnapshotMarkdown` + `SnapshotJson`).
- Manual saves always record a new version when content changes; autosaves throttle version creation sensibly so history stays readable.
- Restoring an older version (`POST /api/journal/{id}/restore/{versionNumber}`) creates a new forward version rather than overwriting history.

### 2.5 Dual Visual Signature: Hyper-Realistic PBR 3D Carbon Neural Core & 2D Hive Mind Universe
- **Fixed Full-Viewport PBR 3D Carbon Neural Core (`NeuralCoreCanvas.tsx`)**: Built on **Three.js** Physically Based Rendering (`MeshPhysicalMaterial`, `ACESFilmicToneMapping`, `PMREMGenerator` dark-studio HDR softbox reflection rig, and thresholded `UnrealBloomPass` post-processing). Combines 12 convex aerodynamic 3K twill-weave clearcoated carbon-fiber cowlings (with hydraulic scroll-breathing actuation and satin-titanium fasteners), three concentric CNC-machined aerospace titanium gimbal rings carrying 8 crystal sector satellites, and a faceted refractive diamond-crystal chamber (`transmission: 0.93`, `ior: 2.38`) encasing 16 3D fiber-optic synaptic conduits with live traveling light pulses. Driven by **Lenis** smooth scroll (`useAscendMotion.ts`), the sculpture rises into the Hero stage on load, then rotates across 3 axes and glides `Center → Left → Right → Left-Center → Center` as you scroll.
- **Interactive 2D Neural Graph Engine (`HiveMindPage.tsx`)**: Layout physics use **`d3-force`** (`forceLink`, `forceManyBody`, `forceCollide`, plus orbital sector constellation attractors `forceX`/`forceY` in Universe View) paired with **`d3-zoom`** on a `devicePixelRatio`-scaled HTML5 `<canvas>` for crisp 60fps concept exploration and rule-based **Knowledge Gap Detection** without external AI dependencies.

---

## 3. Future AI Extensibility Seams (Intentionally Unimplemented)

Per product specification, **zero external or paid AI dependencies exist in this build**. Clean service boundaries allow optional future local or cloud LLM adapters to plug in cleanly without altering database contracts:
- `TopicIntelligenceService` can be extended with an optional `IKnowledgeCoachProvider` to critique `JournalEntry.PersonalExplanation` text alongside the deterministic 5-pillar score.
- `PracticeRevisionsController` separates `PracticePrompt` bank items from `PracticeRecord` attempts so future prompt generators can populate `PracticePrompts` using the exact same schema.
