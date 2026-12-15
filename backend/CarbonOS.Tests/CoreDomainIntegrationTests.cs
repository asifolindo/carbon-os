using System.ComponentModel.DataAnnotations;
using CarbonOS.Api.Controllers;
using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Enums;
using CarbonOS.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Tests;

public class CoreDomainIntegrationTests : IDisposable
{
    private readonly SqliteConnection _connection;
    private readonly CarbonDbContext _db;
    private readonly ChangelogService _changelog;
    private readonly TopicIntelligenceService _intelligence;
    private readonly SpacedRepetitionService _revisions;
    private readonly StudyTimerService _timer;
    private readonly DataManagementService _dataService;

    public CoreDomainIntegrationTests()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();

        var options = new DbContextOptionsBuilder<CarbonDbContext>()
            .UseSqlite(_connection)
            .Options;

        _db = new CarbonDbContext(options);
        _db.Database.EnsureCreated();
        DatabaseSeeder.SeedAsync(_db).GetAwaiter().GetResult();

        _changelog = new ChangelogService(_db);
        _intelligence = new TopicIntelligenceService(_db);
        _revisions = new SpacedRepetitionService(_db, _changelog);
        _timer = new StudyTimerService(_db, _changelog);
        _dataService = new DataManagementService(_db);
    }

    [Fact]
    public async Task SeedData_CreatesEightSectorsAndCentralTopicsWithoutDuplicates()
    {
        var sectors = await _db.Sectors.CountAsync();
        var topics = await _db.Topics.CountAsync();
        var paths = await _db.LearningPaths.Include(p => p.PathTopics).ToListAsync();

        Assert.Equal(8, sectors);
        Assert.True(topics >= 38);
        Assert.Equal(3, paths.Count);

        // Verify central Topic identity shared across multiple paths without duplicating Topic rows
        var sqlViews = await _db.Topics.SingleAsync(t => t.Slug == "sql-views");
        var pathsContainingSqlViews = await _db.LearningPathTopics.CountAsync(pt => pt.TopicId == sqlViews.Id);
        Assert.Equal(2, pathsContainingSqlViews);
    }

    [Fact]
    public async Task StudyTimer_UsesTimestampsAcrossPauseResumeAndUpdatesTopicStudyMinutes()
    {
        var topic = await _db.Topics.FirstAsync(t => t.Slug == "algorithmic-complexity");
        Assert.Equal(0, topic.ActualStudyMinutes);

        var t0 = new DateTime(2026, 12, 8, 10, 0, 0, DateTimeKind.Utc);
        await _timer.StartAsync(new StartTimerRequest
        {
            Mode = TimerMode.Stopwatch,
            SessionType = StudySessionType.Learning,
            TopicIds = new List<int> { topic.Id },
            DraftNotes = "Analyzing Big-O complexity"
        }, t0);

        // Simulate 18 minutes elapsed before pause
        var liveBeforePause = await _timer.GetLiveStateAsync(t0.AddMinutes(18));
        Assert.Equal(18 * 60, liveBeforePause.ElapsedStudySeconds);

        await _timer.PauseAsync(t0.AddMinutes(18));

        // Simulate 40 minutes idle while paused (must NOT add study time)
        var liveDuringPause = await _timer.GetLiveStateAsync(t0.AddMinutes(58));
        Assert.Equal(18 * 60, liveDuringPause.ElapsedStudySeconds);

        // Resume and study 12 more minutes (total = 30 minutes)
        await _timer.ResumeAsync(t0.AddMinutes(58));
        var session = await _timer.StopAndSaveAsync(new StopTimerRequest { FocusRating = 5 }, t0.AddMinutes(70));

        Assert.Equal(30, session.DurationMinutes);

        var reloadedTopic = await _db.Topics.AsNoTracking().FirstAsync(t => t.Id == topic.Id);
        Assert.Equal(30, reloadedTopic.ActualStudyMinutes);
        Assert.Equal(TopicStatus.Learning, reloadedTopic.Status);
    }

    [Fact]
    public async Task Journal_PreservesHistoricalVersionsAndSupportsNonDestructiveRestore()
    {
        var controller = new JournalController(_db, _changelog);
        var topic = await _db.Topics.FirstAsync(t => t.Slug == "clean-architecture");

        var createRes = await controller.CreateEntry(new UpsertJournalEntryRequest
        {
            TopicId = topic.Id,
            Title = "Clean Architecture Notes",
            PersonalExplanation = "Version 1 explanation of inward dependencies.",
            SelfEvaluationRating = 3
        });
        var created = ((CreatedResult)createRes.Result!).Value as JournalEntryDto;
        Assert.NotNull(created);
        Assert.Single(created!.Versions);

        var updateRes = await controller.UpdateEntry(created.Id, new UpsertJournalEntryRequest
        {
            TopicId = topic.Id,
            Title = "Clean Architecture Notes",
            PersonalExplanation = "Version 2 expanded explanation with Domain, Application, and Infrastructure rings.",
            SelfEvaluationRating = 4,
            IsAutosave = false
        });
        var updated = ((OkObjectResult)updateRes.Result!).Value as JournalEntryDto;
        Assert.NotNull(updated);
        Assert.Equal(2, updated!.CurrentVersionNumber);
        Assert.Equal(2, updated.Versions.Count);

        var restoreRes = await controller.RestoreVersion(created.Id, 1);
        var restored = ((OkObjectResult)restoreRes.Result!).Value as JournalEntryDto;
        Assert.NotNull(restored);
        Assert.Equal(3, restored!.CurrentVersionNumber);
        Assert.Contains("Version 1 explanation", restored.PersonalExplanation);
    }

    [Fact]
    public async Task SpacedRepetition_AdjustsIntervalsDownOnStruggleAndUpOnStrongRecall()
    {
        var intervals = new[] { 1, 3, 7, 14, 30 };

        var struggled = SpacedRepetitionService.CalculateNextRevision(2, 7, 2.5, 0, recallQuality: 1, intervals);
        Assert.Equal(1, struggled.NewIntervalDays);
        Assert.Equal(1, struggled.NewConsecutiveStruggles);

        var strong = SpacedRepetitionService.CalculateNextRevision(1, 3, 2.5, 0, recallQuality: 4, intervals);
        Assert.Equal(7, strong.NewIntervalDays);
        Assert.Equal(0, strong.NewConsecutiveStruggles);
    }

    [Fact]
    public async Task TopicStatus_BlocksUnbackedMasteryUnlessExplicitManualOverride()
    {
        var controller = new TopicsController(_db, _intelligence, _changelog);
        var unstudied = await _db.Topics.FirstAsync(t => t.Slug == "docker-containers");

        await Assert.ThrowsAsync<ValidationException>(async () =>
        {
            await controller.UpdateTopicStatus(unstudied.Id, new UpdateTopicStatusRequest
            {
                Status = TopicStatus.Mastered,
                ForceManualOverride = false
            });
        });

        var overrideRes = await controller.UpdateTopicStatus(unstudied.Id, new UpdateTopicStatusRequest
        {
            Status = TopicStatus.Mastered,
            ForceManualOverride = true,
            OverrideReason = "Prior professional Docker experience"
        });
        var overridden = ((OkObjectResult)overrideRes.Result!).Value as TopicSummaryDto;

        Assert.NotNull(overridden);
        Assert.Equal(TopicStatus.Mastered, overridden!.Status);
        Assert.True(overridden.IsManualStatusOverride);
        Assert.False(overridden.Evidence.MeetsMasteryCriteria);
    }

    [Fact]
    public async Task HiveMindAndClearDemo_ReflectLiveUnifiedDatabaseRecords()
    {
        var hiveController = new HiveMindController(_db, _intelligence);
        var payload = ((OkObjectResult)(await hiveController.GetKnowledgeUniverse()).Result!).Value as HiveMindPayloadDto;

        Assert.NotNull(payload);
        Assert.True(payload!.Nodes.Count >= 38);
        Assert.True(payload.Edges.Count >= 40);
        Assert.True(payload.CrossSectorBridgeCount >= 8);
        Assert.NotEmpty(payload.KnowledgeGaps);

        // Clearing demo activity removes demo sessions/journals/projects while preserving all 8 sectors & topics
        var removed = await _dataService.ClearDemoActivityAsync();
        Assert.True(removed > 0);
        Assert.False(await _dataService.HasDemoDataAsync());
        Assert.Equal(8, await _db.Sectors.CountAsync());
        Assert.True(await _db.Topics.CountAsync() >= 38);
    }

    [Fact]
    public async Task HaveProblemsStatus_And_DailyAnalyticsDescending_And_GitHubUrlParser_WorkAccurately()
    {
        // 1. Mark a topic as HaveProblems -> must surface immediately in WeakTopics
        var topicController = new TopicsController(_db, _intelligence, _changelog);
        var target = await _db.Topics.FirstAsync(t => t.Slug == "jwt-authentication");
        var statusRes = await topicController.UpdateTopicStatus(target.Id, new UpdateTopicStatusRequest
        {
            Status = TopicStatus.HaveProblems
        });
        var updatedTopic = ((OkObjectResult)statusRes.Result!).Value as TopicSummaryDto;
        Assert.NotNull(updatedTopic);
        Assert.Equal(TopicStatus.HaveProblems, updatedTopic!.Status);

        var weak = await _intelligence.GetWeakTopicsAsync();
        Assert.Contains(weak, w => w.TopicId == target.Id && w.CurrentStatus == TopicStatus.HaveProblems);

        // 2. Log two study sessions on a specific date with different durations -> Daily breakdown must sort descending
        var topicShort = await _db.Topics.FirstAsync(t => t.Slug == "docker-containers");
        var topicLong = await _db.Topics.FirstAsync(t => t.Slug == "clean-architecture");
        var testDay = new DateTime(2026, 12, 9, 9, 0, 0, DateTimeKind.Utc);

        _db.StudySessions.Add(new CarbonOS.Api.Models.Entities.StudySession
        {
            SessionDateUtc = testDay.Date,
            StartTimeUtc = testDay,
            EndTimeUtc = testDay.AddMinutes(25),
            DurationMinutes = 25,
            SessionType = StudySessionType.Learning,
            FocusRating = 4,
            Notes = "Short Docker session",
            SessionTopics = new List<CarbonOS.Api.Models.Entities.SessionTopic>
            {
                new() { TopicId = topicShort.Id, AllocatedMinutes = 25 }
            }
        });
        _db.StudySessions.Add(new CarbonOS.Api.Models.Entities.StudySession
        {
            SessionDateUtc = testDay.Date,
            StartTimeUtc = testDay.AddHours(2),
            EndTimeUtc = testDay.AddHours(2).AddMinutes(85),
            DurationMinutes = 85,
            SessionType = StudySessionType.CodingImplementation,
            FocusRating = 5,
            Notes = "Deep Clean Architecture session",
            SessionTopics = new List<CarbonOS.Api.Models.Entities.SessionTopic>
            {
                new() { TopicId = topicLong.Id, AllocatedMinutes = 85 }
            }
        });
        await _db.SaveChangesAsync();

        var dashController = new DashboardAnalyticsController(_db, _intelligence, _timer, _dataService);
        var dailyRes = await dashController.GetDailyAnalytics("2026-12-09");
        var dailyDto = ((OkObjectResult)dailyRes.Result!).Value as DailyAnalyticsBreakdownDto;
        Assert.NotNull(dailyDto);
        Assert.True(dailyDto!.Items.Count >= 2);
        Assert.True(dailyDto.Items[0].Minutes >= dailyDto.Items[1].Minutes);
        Assert.Equal(topicLong.Id, dailyDto.Items[0].TopicId);

        // 3. GitHub URL & shorthand parser
        Assert.True(GitHubSyncService.TryParseOwnerRepo("https://github.com/dotnet/aspnetcore.git", out var o1, out var r1));
        Assert.Equal("dotnet", o1);
        Assert.Equal("aspnetcore", r1);

        Assert.True(GitHubSyncService.TryParseOwnerRepo("facebook/react", out var o2, out var r2));
        Assert.Equal("facebook", o2);
        Assert.Equal("react", r2);
    }

    [Fact]
    public async Task TimedModes_NeverCountPastTargetDurationAfterReachingZero()
    {
        var topic = await _db.Topics.FirstAsync(t => t.Slug == "docker-containers");
        var t0 = new DateTime(2026, 12, 15, 9, 0, 0, DateTimeKind.Utc);

        await _timer.StartAsync(new StartTimerRequest
        {
            Mode = TimerMode.Pomodoro,
            PomodoroWorkMinutes = 25,
            ShortBreakMinutes = 5,
            LongBreakMinutes = 15,
            CyclesBeforeLongBreak = 4,
            SessionType = StudySessionType.Learning,
            TopicIds = new List<int> { topic.Id }
        }, t0);

        // Even if 120 minutes pass before user interacts, Pomodoro 25m focus must cap at 25m (1500s) and 0 remaining
        var liveOvertime = await _timer.GetLiveStateAsync(t0.AddMinutes(120));
        Assert.Equal(25 * 60, liveOvertime.ElapsedStudySeconds);
        Assert.Equal(0, liveOvertime.RemainingSeconds);

        var saved = await _timer.StopAndSaveAsync(new StopTimerRequest { FocusRating = 5 }, t0.AddMinutes(120));
        Assert.Equal(25, saved.DurationMinutes);
    }

    [Fact]
    public async Task DbContext_NormalizesUnspecifiedAndLocalDateTimesToUtcForPostgreSqlSafety()
    {
        var unspecifiedDeadline = new DateTime(2026, 12, 31, 18, 30, 0, DateTimeKind.Unspecified);
        var goal = new CarbonOS.Api.Models.Entities.LearningGoal
        {
            Title = "Finish EF Core Mastery",
            Description = "PostgreSQL timestamptz safety check",
            PeriodOrCategory = GoalCategory.TopicCompletion,
            TargetValue = 10,
            Unit = "topics",
            DeadlineUtc = unspecifiedDeadline
        };

        _db.LearningGoals.Add(goal);
        await _db.SaveChangesAsync();

        Assert.NotNull(goal.DeadlineUtc);
        Assert.Equal(DateTimeKind.Utc, goal.DeadlineUtc!.Value.Kind);
    }

    [Fact]
    public async Task MultiUser_ChildJoinTablesAndBlankOnboarding_StayStrictlyIsolatedAcrossResetAndExport()
    {
        // User 1 already has demo projects, Kanban tasks, journal versions, and session topics
        var user1TasksBefore = await _db.ProjectTasks.IgnoreQueryFilters().CountAsync();
        var user1VersionsBefore = await _db.JournalVersions.IgnoreQueryFilters().CountAsync();
        Assert.True(user1TasksBefore > 0);
        Assert.True(user1VersionsBefore > 0);

        // Register User 2 with "blank" template
        var user2 = new CarbonOS.Api.Models.Entities.AppUser
        {
            Email = "user2@carbon.os",
            DisplayName = "Blank Learner",
            PasswordHash = PasswordHasherUtil.HashPassword("secret123"),
            ActiveTemplate = "blank"
        };
        _db.Users.Add(user2);
        await _db.SaveChangesAsync();

        var options = new DbContextOptionsBuilder<CarbonDbContext>()
            .UseSqlite(_connection)
            .Options;
        var user2Current = new StubCurrentUser(user2.Id);
        using var dbUser2 = new CarbonDbContext(options, user2Current);

        var onboarding2 = new TemplateOnboardingService(dbUser2);
        await onboarding2.SeedTemplateForUserAsync(user2.Id, "blank");

        // Blank user MUST receive 1 default sector AND 1 default technology so Topic creation works immediately
        Assert.Equal(1, await dbUser2.Sectors.CountAsync());
        Assert.Equal(1, await dbUser2.Technologies.CountAsync());

        // User 2 exports backup -> must NOT contain User 1's Kanban tasks or journal versions
        var dataSvc2 = new DataManagementService(dbUser2, user2Current, onboarding2);
        var export2 = await dataSvc2.ExportBackupAsync();
        Assert.Empty(export2.ProjectTasks);
        Assert.Empty(export2.JournalVersions);

        // User 2 performs Factory Reset -> must NOT delete User 1's Kanban tasks or journal versions, and must re-seed User 2
        await dataSvc2.ResetToStarterSeedAsync();
        Assert.Equal(user1TasksBefore, await _db.ProjectTasks.IgnoreQueryFilters().CountAsync());
        Assert.Equal(user1VersionsBefore, await _db.JournalVersions.IgnoreQueryFilters().CountAsync());
        Assert.Equal(1, await dbUser2.Technologies.CountAsync());
    }

    private sealed class StubCurrentUser : ICurrentUserService
    {
        public StubCurrentUser(int userId) => UserId = userId;
        public int UserId { get; }
        public bool IsAuthenticated => true;
    }

    public void Dispose()
    {
        _db.Dispose();
        _connection.Dispose();
    }
}
