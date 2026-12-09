using CarbonOS.Api.Models.Enums;

namespace CarbonOS.Api.Models.Dtos;

// ==================== DASHBOARD & ANALYTICS ====================

public record DailyStudyPointDto(string Date, int Minutes, int SessionCount, double AverageFocus);

public record SectorProgressItemDto(
    int SectorId,
    string SectorName,
    string ColorHex,
    int TotalTopics,
    int MasteredTopics,
    int LearningTopics,
    int StudyMinutes,
    double CompletionPercent
);

public record TechStudyItemDto(
    int TechnologyId,
    string TechnologyName,
    string SectorName,
    string ColorHex,
    int Minutes,
    int TopicCount,
    int MasteredCount
);

public record SessionTypeBreakdownDto(string SessionType, int Minutes, int SessionCount);

public record MasteryDistributionItemDto(string Status, int Count, double Percent);

public record WeakTopicInsightDto(
    int TopicId,
    string TopicName,
    string TechnologyName,
    string SectorName,
    TopicStatus CurrentStatus,
    int ActualStudyMinutes,
    double? AveragePracticeScore,
    double? AverageSelfRating,
    int FailedOrPartialAttempts,
    int ConsecutiveRevisionStruggles,
    List<string> Reasons,
    string RecommendedAction
);

public record DashboardSummaryDto(
    // Study overview
    int TodayStudyMinutes,
    int WeeklyStudyMinutes,
    int TotalStudyMinutes,
    int DailyTargetMinutes,
    int WeeklyTargetMinutes,
    int CurrentStreakDays,
    int LongestStreakDays,
    double AverageFocusRating,
    bool HasDemoData,

    // Active path & progress
    int? ActiveLearningPathId,
    string? ActiveLearningPathName,
    double ActivePathCompletionPercent,
    double OverallCompletionPercent,
    int TotalTopics,
    int MasteredTopics,
    int LearningTopics,
    int NeedsPracticeTopics,
    int RevisionDueCount,
    int OverdueRevisionCount,
    int AppliedTopicsCount,

    // Continue learning & planned tasks
    TopicSummaryDto? RecommendedNextTopic,
    List<TopicSummaryDto> CurrentlyStudyingTopics,
    List<TopicSummaryDto> RecentlyCompletedTopics,
    List<TopicSummaryDto> TopicsRequiringPractice,
    List<RevisionScheduleDto> UpcomingRevisions,
    List<WeakTopicInsightDto> WeakTopics,

    // Recent items & projects
    List<StudySessionDto> RecentSessions,
    List<JournalEntryDto> RecentJournalEntries,
    List<ProjectDto> ActiveProjects,
    List<ProjectTaskDto> PendingProjectTasks,

    // Charts & distributions
    List<SectorProgressItemDto> SectorProgress,
    List<MasteryDistributionItemDto> MasteryDistribution,
    List<DailyStudyPointDto> Last14DaysTrend,
    ActiveTimerStateDto ActiveTimer
);

public record HeatmapDayDto(string Date, int Minutes, int Level, int Sessions);

public record AnalyticsOverviewDto(
    int TotalStudyMinutes,
    int Last7DaysMinutes,
    int Last30DaysMinutes,
    int TotalSessions,
    double AverageSessionMinutes,
    double AverageFocusRating,
    int CurrentStreakDays,
    int LongestStreakDays,
    int StudyDaysLast30,
    double ConsistencyPercentLast30,
    int TotalTopics,
    int MasteredTopics,
    int AppliedTopics,
    double KnowledgeCoveragePercent,
    double AveragePracticeRating,
    double AverageRevisionRecall,
    int CompletedProjectsCount,
    int ActiveProjectsCount,
    int PendingTasksCount,
    int ProjectStudyMinutes,

    List<DailyStudyPointDto> DailyTrends30d,
    List<DailyStudyPointDto> WeeklyTrends12w,
    List<DailyStudyPointDto> MonthlyTrends6m,
    List<TechStudyItemDto> TimeByTechnology,
    List<TopicStudyBreakdownDto> TopStudiedTopics,
    List<SessionTypeBreakdownDto> TimeBySessionType,
    List<MasteryDistributionItemDto> MasteryDistribution,
    List<SectorCoverageDto> SectorCoverage,
    List<HeatmapDayDto> ActivityHeatmap,
    List<WeakTopicInsightDto> WeakTopics,
    List<LearningGoalDto> Goals,
    List<MilestoneDto> Milestones
);

public record TopicStudyBreakdownDto(int TopicId, string TopicName, string TechnologyName, string Status, int Minutes);

public record DailyTopicTimeItemDto(
    int? TopicId,
    string Title,
    string CategoryOrTech,
    string ColorHex,
    string? TopicStatus,
    int Minutes,
    double SharePercent,
    int SessionCount,
    string LatestNotes
);

public record NeglectedPriorityTopicDto(
    int TopicId,
    string TopicName,
    string TechnologyName,
    string Priority,
    string Status,
    int DaysSinceLastStudy
);

public record AnalyticsInsightsDto(
    string PeakFocusWindowLabel,
    int PeakFocusWindowMinutes,
    double FocusEfficiencyScore,
    int ActiveDaysThisMonth,
    int TotalDaysElapsedThisMonth,
    List<NeglectedPriorityTopicDto> NeglectedPriorityTopics
);

public record DailyAnalyticsBreakdownDto(
    string Date,
    int TotalMinutes,
    int DailyTargetMinutes,
    double TargetCompletionPercent,
    int SessionCount,
    double AverageFocusRating,
    List<DailyTopicTimeItemDto> Items,
    List<StudySessionDto> Sessions,
    AnalyticsInsightsDto Insights
);

// ==================== GITHUB PROJECT INTEGRATION ====================

public record GitHubCommitItemDto(
    string Sha,
    string ShortSha,
    string Message,
    string AuthorName,
    DateTime CommittedAtUtc,
    string HtmlUrl
);

public record GitHubIssueItemDto(
    int Number,
    string Title,
    string HtmlUrl,
    List<string> Labels,
    DateTime CreatedAtUtc
);

public record GitHubRepoSyncDto(
    string Owner,
    string RepoName,
    string FullName,
    string HtmlUrl,
    string Description,
    string PrimaryLanguage,
    int StargazersCount,
    int ForksCount,
    int OpenIssuesCount,
    string DefaultBranch,
    DateTime? PushedAtUtc,
    bool IsPrivate,
    List<GitHubCommitItemDto> RecentCommits,
    List<GitHubIssueItemDto> OpenIssues
);

public record GitHubIssueImportResultDto(
    int ImportedCount,
    int SkippedDuplicateCount,
    ProjectDto Project
);

// ==================== SETTINGS & BACKUP ====================

public record UserSettingsDto(
    string ThemeMode,
    string AccentColor,
    bool ReducedMotion,
    bool CompactMode,
    int DailyStudyTargetMinutes,
    int WeeklyStudyTargetMinutes,
    int DefaultCountdownMinutes,
    int PomodoroWorkMinutes,
    int ShortBreakMinutes,
    int LongBreakMinutes,
    int PomodoroCyclesBeforeLongBreak,
    List<int> RevisionIntervalsDays,
    string WeekStartDay,
    string DateTimeFormat,
    bool EnableReminders,
    bool EnableAutosave,
    bool EnableBrowserNotifications,
    string DashboardWidgetsJson,
    bool HasDemoData,
    bool HasGitHubToken,
    DateTime UpdatedAtUtc
);

public class UpdateUserSettingsRequest
{
    public string ThemeMode { get; set; } = "dark";
    public string AccentColor { get; set; } = "#5df0a8";
    public bool ReducedMotion { get; set; }
    public bool CompactMode { get; set; }
    public int DailyStudyTargetMinutes { get; set; } = 120;
    public int WeeklyStudyTargetMinutes { get; set; } = 720;
    public int DefaultCountdownMinutes { get; set; } = 45;
    public int PomodoroWorkMinutes { get; set; } = 25;
    public int ShortBreakMinutes { get; set; } = 5;
    public int LongBreakMinutes { get; set; } = 15;
    public int PomodoroCyclesBeforeLongBreak { get; set; } = 4;
    public List<int> RevisionIntervalsDays { get; set; } = new() { 1, 3, 7, 14, 30 };
    public string WeekStartDay { get; set; } = "Monday";
    public string DateTimeFormat { get; set; } = "24h";
    public bool EnableReminders { get; set; } = true;
    public bool EnableAutosave { get; set; } = true;
    public bool EnableBrowserNotifications { get; set; }
    public string DashboardWidgetsJson { get; set; } = "{}";
    public string? GitHubPersonalAccessToken { get; set; }
    public bool ClearGitHubToken { get; set; }
}
