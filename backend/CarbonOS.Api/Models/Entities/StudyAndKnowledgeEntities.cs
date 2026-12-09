using System.ComponentModel.DataAnnotations;
using CarbonOS.Api.Models.Enums;

namespace CarbonOS.Api.Models.Entities;

/// <summary>
/// Persisted singleton active timer state using UTC timestamps so refreshes,
/// inactive browser tabs, or app restarts preserve exact elapsed time without drift.
/// </summary>
public class ActiveTimerState : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public TimerMode Mode { get; set; } = TimerMode.Pomodoro;
    public TimerRunStatus Status { get; set; } = TimerRunStatus.Idle;

    public DateTime? StartedAtUtc { get; set; }
    public DateTime? LastResumedAtUtc { get; set; }

    public int AccumulatedStudySeconds { get; set; }
    public int AccumulatedBreakSeconds { get; set; }
    public int TargetDurationSeconds { get; set; } = 25 * 60;

    public int PomodoroWorkMinutes { get; set; } = 25;
    public int ShortBreakMinutes { get; set; } = 5;
    public int LongBreakMinutes { get; set; } = 15;
    public int CyclesBeforeLongBreak { get; set; } = 4;
    public int CurrentCycle { get; set; } = 1;
    public bool IsOnBreak { get; set; }

    public StudySessionType SessionType { get; set; } = StudySessionType.Learning;
    public int? TechnologyId { get; set; }
    public int? ProjectId { get; set; }

    [MaxLength(1000)]
    public string SelectedTopicIdsJson { get; set; } = "[]";

    [MaxLength(4000)]
    public string DraftNotes { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string DraftOutcome { get; set; } = string.Empty;

    public int FocusRating { get; set; } = 4;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class StudySession : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public DateTime SessionDateUtc { get; set; } = DateTime.UtcNow.Date;
    public DateTime StartTimeUtc { get; set; } = DateTime.UtcNow;
    public DateTime EndTimeUtc { get; set; } = DateTime.UtcNow;
    public int DurationMinutes { get; set; }
    public int BreakMinutes { get; set; }

    public TimerMode TimerModeUsed { get; set; } = TimerMode.Stopwatch;
    public StudySessionType SessionType { get; set; } = StudySessionType.Learning;

    public int? TechnologyId { get; set; }
    public Technology? Technology { get; set; }

    public int? ProjectId { get; set; }
    public Project? Project { get; set; }

    public int FocusRating { get; set; } = 4;

    [MaxLength(4000)]
    public string Notes { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Outcome { get; set; } = string.Empty;

    public bool IsManualEntry { get; set; }
    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<SessionTopic> SessionTopics { get; set; } = new List<SessionTopic>();
}

public class SessionTopic
{
    public int StudySessionId { get; set; }
    public StudySession? StudySession { get; set; }

    public int TopicId { get; set; }
    public Topic? Topic { get; set; }

    public int AllocatedMinutes { get; set; }
}

public class JournalEntry : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int TopicId { get; set; }
    public Topic? Topic { get; set; }

    [Required, MaxLength(220)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(30)]
    public string EntryMode { get; set; } = "Structured";

    public string PersonalExplanation { get; set; } = string.Empty;
    public string HowItWorks { get; set; } = string.Empty;
    public string WhyItIsUsed { get; set; } = string.Empty;
    public string PracticalExamples { get; set; } = string.Empty;
    public string CodeExamples { get; set; } = string.Empty;
    public string CommonMistakes { get; set; } = string.Empty;
    public string ConfusingAreas { get; set; } = string.Empty;
    public string Questions { get; set; } = string.Empty;
    public string KeyTakeaways { get; set; } = string.Empty;
    public string FreeformContent { get; set; } = string.Empty;

    public int SelfEvaluationRating { get; set; } = 3;

    [MaxLength(1000)]
    public string RelatedTopicIdsJson { get; set; } = "[]";

    public int CurrentVersionNumber { get; set; } = 1;
    public bool IsDemo { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<JournalVersion> Versions { get; set; } = new List<JournalVersion>();
}

public class JournalVersion
{
    public int Id { get; set; }
    public int JournalEntryId { get; set; }
    public JournalEntry? JournalEntry { get; set; }

    public int VersionNumber { get; set; }

    [Required, MaxLength(220)]
    public string Title { get; set; } = string.Empty;

    public string SnapshotMarkdown { get; set; } = string.Empty;
    public string SnapshotJson { get; set; } = "{}";
    public int SelfEvaluationRating { get; set; } = 3;

    [MaxLength(300)]
    public string ChangeSummary { get; set; } = "Saved snapshot";

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class PracticePrompt : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int TopicId { get; set; }
    public Topic? Topic { get; set; }

    public PracticeType PracticeType { get; set; } = PracticeType.QuestionAnswer;

    [Required, MaxLength(2000)]
    public string PromptText { get; set; } = string.Empty;

    [MaxLength(4000)]
    public string ReferenceAnswer { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string? OptionsJson { get; set; }

    public int? CorrectOptionIndex { get; set; }
    public DifficultyLevel Difficulty { get; set; } = DifficultyLevel.Intermediate;
    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class PracticeRecord : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int TopicId { get; set; }
    public Topic? Topic { get; set; }

    public int? PracticePromptId { get; set; }
    public PracticePrompt? PracticePrompt { get; set; }

    public PracticeType PracticeType { get; set; } = PracticeType.QuestionAnswer;
    public DateTime PracticedAtUtc { get; set; } = DateTime.UtcNow;

    [Required, MaxLength(2000)]
    public string QuestionOrTask { get; set; } = string.Empty;

    [MaxLength(8000)]
    public string UserAnswer { get; set; } = string.Empty;

    public PracticeOutcome Outcome { get; set; } = PracticeOutcome.Passed;
    public int? ObjectiveScorePercent { get; set; }
    public int SelfRating { get; set; } = 3;

    [MaxLength(2000)]
    public string Mistakes { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string WeakPoints { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Notes { get; set; } = string.Empty;

    [MaxLength(500)]
    public string RecommendedNextAction { get; set; } = string.Empty;

    public bool IsDemo { get; set; }
}

public class RevisionSchedule : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int TopicId { get; set; }
    public Topic? Topic { get; set; }

    public int CurrentStepIndex { get; set; }
    public int CurrentIntervalDays { get; set; } = 1;
    public double EaseFactor { get; set; } = 2.5;
    public DateTime NextRevisionDueUtc { get; set; } = DateTime.UtcNow.AddDays(1);
    public DateTime? LastRevisedAtUtc { get; set; }
    public int? LastRecallQuality { get; set; }
    public int ConsecutiveStruggles { get; set; }
    public int TotalRevisionsCompleted { get; set; }
    public bool IsPaused { get; set; }
}

public class RevisionRecord : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int TopicId { get; set; }
    public Topic? Topic { get; set; }

    public DateTime RevisedAtUtc { get; set; } = DateTime.UtcNow;

    [MaxLength(120)]
    public string PromptTypeUsed { get; set; } = "Explain concept without notes";

    [MaxLength(4000)]
    public string RecallNotes { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string ForgottenDetails { get; set; } = string.Empty;

    public int RecallQuality { get; set; } = 3;
    public int PreviousIntervalDays { get; set; }
    public int NewIntervalDays { get; set; }
    public DateTime NextScheduledAtUtc { get; set; }
    public int DurationMinutes { get; set; } = 10;
    public bool IsDemo { get; set; }
}
