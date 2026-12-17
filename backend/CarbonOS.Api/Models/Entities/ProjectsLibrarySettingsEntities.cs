using System.ComponentModel.DataAnnotations;
using CarbonOS.Api.Models.Enums;

namespace CarbonOS.Api.Models.Entities;

public class Project : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    public ProjectCategory ProjectType { get; set; } = ProjectCategory.MiniProject;

    [MaxLength(3000)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Objectives { get; set; } = string.Empty;

    [MaxLength(500)]
    public string TechnologyStack { get; set; } = string.Empty;

    [MaxLength(3000)]
    public string Features { get; set; } = string.Empty;

    [MaxLength(3000)]
    public string Requirements { get; set; } = string.Empty;

    public DateTime? StartDateUtc { get; set; }
    public DateTime? TargetCompletionDateUtc { get; set; }
    public DateTime? ActualCompletionDateUtc { get; set; }

    public ProjectStatus Status { get; set; } = ProjectStatus.Planned;
    public int ManualProgressPercent { get; set; }

    [MaxLength(500)]
    public string? GitHubUrl { get; set; }

    [MaxLength(500)]
    public string? DeploymentUrl { get; set; }

    [MaxLength(4000)]
    public string ScreenshotsJson { get; set; } = "[]";

    [MaxLength(4000)]
    public string BugsAndSolutions { get; set; } = string.Empty;

    [MaxLength(4000)]
    public string LessonsLearned { get; set; } = string.Empty;

    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<ProjectTask> Tasks { get; set; } = new List<ProjectTask>();
    public ICollection<ProjectTopic> ProjectTopics { get; set; } = new List<ProjectTopic>();
    public ICollection<StudySession> StudySessions { get; set; } = new List<StudySession>();
}

public class ProjectTask
{
    public int Id { get; set; }
    public int ProjectId { get; set; }
    public Project? Project { get; set; }

    public int? ParentTaskId { get; set; }
    public ProjectTask? ParentTask { get; set; }
    public ICollection<ProjectTask> Subtasks { get; set; } = new List<ProjectTask>();

    [Required, MaxLength(250)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(1500)]
    public string Description { get; set; } = string.Empty;

    public KanbanTaskStatus KanbanStatus { get; set; } = KanbanTaskStatus.ToDo;
    public PriorityLevel Priority { get; set; } = PriorityLevel.Medium;
    public DateTime? DeadlineUtc { get; set; }
    public int OrderIndex { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class ProjectTopic
{
    public int ProjectId { get; set; }
    public Project? Project { get; set; }

    public int TopicId { get; set; }
    public Topic? Topic { get; set; }

    public TopicApplicationLevel ApplicationLevel { get; set; } = TopicApplicationLevel.Applied;

    [MaxLength(500)]
    public string SkillsDemonstrated { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string ImplementationNotes { get; set; } = string.Empty;
}

public class Resource : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(250)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(1000)]
    public string UrlOrReference { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    public ResourceCategory ResourceType { get; set; } = ResourceCategory.OfficialDocs;

    [MaxLength(500)]
    public string TagsCsv { get; set; } = string.Empty;

    public bool IsBookmarked { get; set; }
    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<ResourceTopic> ResourceTopics { get; set; } = new List<ResourceTopic>();
}

public class ResourceTopic
{
    public int ResourceId { get; set; }
    public Resource? Resource { get; set; }

    public int TopicId { get; set; }
    public Topic? Topic { get; set; }
}

public class CodeSnippet : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(220)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(1500)]
    public string Description { get; set; } = string.Empty;

    [Required, MaxLength(50)]
    public string Language { get; set; } = "csharp";

    public string Code { get; set; } = string.Empty;

    [MaxLength(500)]
    public string TagsCsv { get; set; } = string.Empty;

    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<SnippetTopic> SnippetTopics { get; set; } = new List<SnippetTopic>();
}

public class SnippetTopic
{
    public int CodeSnippetId { get; set; }
    public CodeSnippet? CodeSnippet { get; set; }

    public int TopicId { get; set; }
    public Topic? Topic { get; set; }
}

public class DoubtRecord : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int? TopicId { get; set; }
    public Topic? Topic { get; set; }

    [Required, MaxLength(400)]
    public string Question { get; set; } = string.Empty;

    [MaxLength(3000)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(3000)]
    public string Attempts { get; set; } = string.Empty;

    [MaxLength(3000)]
    public string PossibleSolutions { get; set; } = string.Empty;

    [MaxLength(4000)]
    public string FinalExplanation { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string RelatedResourceIdsJson { get; set; } = "[]";

    public DoubtStatus Status { get; set; } = DoubtStatus.Open;
    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ResolvedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class LearningChangelog : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(80)]
    public string EventType { get; set; } = string.Empty;

    [Required, MaxLength(250)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Summary { get; set; } = string.Empty;

    public int? TopicId { get; set; }
    public Topic? Topic { get; set; }

    public int? ProjectId { get; set; }
    public Project? Project { get; set; }

    public bool IsDemo { get; set; }
    public DateTime OccurredAtUtc { get; set; } = DateTime.UtcNow;
}

public class LearningGoal : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(220)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Description { get; set; } = string.Empty;

    public GoalCategory PeriodOrCategory { get; set; } = GoalCategory.WeeklyStudyMinutes;
    public int TargetValue { get; set; } = 600;
    public int CurrentCustomValue { get; set; }

    [MaxLength(40)]
    public string Unit { get; set; } = "minutes";

    public DateTime? DeadlineUtc { get; set; }
    public bool IsCompleted { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class Milestone : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(220)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(800)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(80)]
    public string Category { get; set; } = "Mastery";

    public int TargetThreshold { get; set; } = 1;
    public DateTime? AchievedAtUtc { get; set; }
    public bool IsDemo { get; set; }
}

public class UserSettings : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [MaxLength(20)]
    public string ThemeMode { get; set; } = "light";

    [MaxLength(20)]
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

    [MaxLength(100)]
    public string RevisionIntervalsCsv { get; set; } = "1,3,7,14,30";

    [MaxLength(20)]
    public string WeekStartDay { get; set; } = "Monday";

    [MaxLength(40)]
    public string DateTimeFormat { get; set; } = "24h";

    public bool EnableReminders { get; set; } = true;
    public bool EnableAutosave { get; set; } = true;
    public bool EnableBrowserNotifications { get; set; }

    [MaxLength(2000)]
    public string DashboardWidgetsJson { get; set; } = "{\"studyOverview\":true,\"learningProgress\":true,\"dailyActivity\":true,\"knowledgeOverview\":true,\"projectOverview\":true,\"productivity\":true}";

    [MaxLength(300)]
    public string? GitHubPersonalAccessToken { get; set; }

    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}
