# CARBON OS — Database Schema, Setup & Backup Guide

## 1. Database Engine & Connection Configuration

Carbon OS uses **Microsoft SQL Server** via **Entity Framework Core 10** (`Microsoft.EntityFrameworkCore.SqlServer`).

Default local connection string (`backend/CarbonOS.Api/appsettings.json`):

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Server=(localdb)\\MSSQLLocalDB;Database=CarbonLearningOS;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True"
  }
}
```

### Overriding the Connection String (Full SQL Server Instance / Credentials)
To point Carbon OS to a full SQL Server Express/Developer instance instead of LocalDB, set the environment variable before launching the API (keep credentials out of source control):

```powershell
$env:ConnectionStrings__DefaultConnection = "Server=localhost\SQLEXPRESS;Database=CarbonLearningOS;Trusted_Connection=True;TrustServerCertificate=True"
dotnet run --project backend/CarbonOS.Api/CarbonOS.Api.csproj --urls http://localhost:5120
```

---

## 2. Relational Schema Overview

All enums are persisted as readable `nvarchar(50)` strings via EF Core value converters for clarity, queryability, and backup portability.

### Core Knowledge Hierarchy
- **`Sectors`** (`Id`, `Name` [Unique], `Slug` [Unique], `Description`, `ColorHex`, `IconName`, `DisplayOrder`)
- **`Technologies`** (`Id`, `SectorId` [FK Restrict], `Name`, `Slug` [Unique], `Category`, `ColorHex`, `DisplayOrder`) — Unique `(SectorId, Name)`
- **`SubjectModules`** (`Id`, `TechnologyId` [FK Cascade], `Name`, `Description`, `DisplayOrder`) — Unique `(TechnologyId, Name)`
- **`Topics`** (**Central Identity**: `Id`, `Name`, `Slug` [Unique], `Description`, `SectorId` [FK Restrict], `TechnologyId` [FK Restrict], `SubjectModuleId` [FK SetNull], `ParentTopicId` [Self-FK NoAction], `Difficulty`, `Priority`, `Status`, `IsManualStatusOverride`, `ManualOverrideReason`, `EstimatedMinutes`, `ActualStudyMinutes`, `IsArchived`, `StartedAtUtc`, `CompletedAtUtc`) — Unique `(TechnologyId, Name)`
- **`TopicRelationships`** (`Id`, `SourceTopicId` [FK NoAction], `TargetTopicId` [FK NoAction], `RelationshipType`, `Label`, `Strength`, `Notes`) — Unique `(SourceTopicId, TargetTopicId, RelationshipType)`
- **`LearningPaths`** & **`LearningPathTopics`** — Unique `(LearningPathId, TopicId)` linking central `Topics` into ordered stages without duplicating topic records.

### Study Activity, Understanding & Retention
- **`ActiveTimerStates`** — Singleton server-persisted timer state (`Mode`, `Status`, `StartedAtUtc`, `LastResumedAtUtc`, `AccumulatedStudySeconds`, `AccumulatedBreakSeconds`, `SelectedTopicIdsJson`, `DraftNotes`).
- **`StudySessions`** & **`SessionTopics`** (Composite PK `(StudySessionId, TopicId)`, `AllocatedMinutes`) — Links multi-topic study sessions to `Technologies`, `Projects`, and central `Topics`.
- **`JournalEntries`** & **`JournalVersions`** — Unique `(JournalEntryId, VersionNumber)` preserving immutable historical explanation snapshots.
- **`PracticePrompts`** & **`PracticeRecords`** — Stores reusable flashcards/quizzes/exercises and historical practice attempts (`Outcome`, nullable `ObjectiveScorePercent`, `SelfRating` 1–5, `Mistakes`, `WeakPoints`, `RecommendedNextAction`).
- **`RevisionSchedules`** (1:1 unique `TopicId`) & **`RevisionRecords`** — Tracks spaced repetition steps, ease factor, `NextRevisionDueUtc`, consecutive struggles, and historical recall ratings.

### Implementation, Library & Telemetry
- **`Projects`**, **`ProjectTasks`** (with self-referencing `ParentTaskId` subtasks & `KanbanStatus`), & **`ProjectTopics`** (Composite PK `(ProjectId, TopicId)` with `ApplicationLevel`: `Studied`, `Practiced`, `Applied`).
- **`Resources`** & **`ResourceTopics`**, **`CodeSnippets`** & **`SnippetTopics`**, **`DoubtRecords`**, **`LearningChangelogs`**.
- **`LearningGoals`**, **`Milestones`**, & **`UserSettings`**.

---

## 3. Running EF Core Migrations

Migrations live in `backend/CarbonOS.Api/Data/Migrations/`.

```powershell
# Start LocalDB if not already running
sqllocaldb start MSSQLLocalDB

# Apply pending migrations manually
dotnet tool run dotnet-ef database update --project backend/CarbonOS.Api/CarbonOS.Api.csproj --startup-project backend/CarbonOS.Api/CarbonOS.Api.csproj

# Add a new migration after schema updates
dotnet tool run dotnet-ef migrations add <MigrationName> --project backend/CarbonOS.Api/CarbonOS.Api.csproj --startup-project backend/CarbonOS.Api/CarbonOS.Api.csproj --output-dir Data/Migrations
```

*(Note: `Program.cs` also runs `db.Database.MigrateAsync()` and `DatabaseSeeder.SeedAsync(db)` automatically on application startup.)*

---

## 4. Backup & Restore Procedures

### Option A — Portable Application JSON Backup (Recommended)
1. Open **Settings & Backup** (`/settings`) in Carbon OS.
2. Click **Export Backup (`.json`)** (or `GET http://localhost:5120/api/data/export`) to save a complete relational snapshot file (`carbon-os-backup-YYYY-MM-DD.json`).
3. To restore on any machine or SQL Server instance, open **Settings & Backup → Select Backup File to Restore** (or `POST /api/data/import`). `DataManagementService` transactionally remaps all SQL Server `IDENTITY` primary and foreign keys to preserve full referential integrity.

### Option B — Native SQL Server `.bak` Backup & Restore
Using `sqlcmd` against LocalDB or SQL Server:

```powershell
# Create native SQL Server backup
sqlcmd -S "(localdb)\MSSQLLocalDB" -Q "BACKUP DATABASE [CarbonLearningOS] TO DISK = N'd:\CARBON OS\CarbonLearningOS.bak' WITH INIT, COMPRESSION;"

# Restore native SQL Server backup
sqlcmd -S "(localdb)\MSSQLLocalDB" -Q "ALTER DATABASE [CarbonLearningOS] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; RESTORE DATABASE [CarbonLearningOS] FROM DISK = N'd:\CARBON OS\CarbonLearningOS.bak' WITH REPLACE; ALTER DATABASE [CarbonLearningOS] SET MULTI_USER;"
```
