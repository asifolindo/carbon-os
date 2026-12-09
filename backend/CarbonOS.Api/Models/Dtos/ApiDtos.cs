using System.ComponentModel.DataAnnotations;
using CarbonOS.Api.Models.Enums;

namespace CarbonOS.Api.Models.Dtos;

// ==================== HIERARCHY & TOPICS ====================

public record SectorDto(
    int Id,
    string Name,
    string Slug,
    string Description,
    string ColorHex,
    string IconName,
    int DisplayOrder,
    int TechnologyCount,
    int TopicCount,
    int MasteredTopicCount,
    int TotalStudyMinutes
);

public class UpsertSectorRequest
{
    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(600)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(20)]
    public string ColorHex { get; set; } = "#5df0a8";

    [MaxLength(50)]
    public string IconName { get; set; } = "Layers";

    public int DisplayOrder { get; set; } = 1;
}

public record TechnologyDto(
    int Id,
    int SectorId,
    string SectorName,
    string Name,
    string Slug,
    string Description,
    string Category,
    string ColorHex,
    int DisplayOrder,
    int TopicCount,
    int MasteredCount,
    int TotalStudyMinutes,
    List<SubjectModuleDto> SubjectModules
);

public record SubjectModuleDto(int Id, int TechnologyId, string Name, string Description, int DisplayOrder);

public class UpsertTechnologyRequest
{
    [Required]
    public int SectorId { get; set; }

    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(600)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(100)]
    public string Category { get; set; } = "Core";

    [MaxLength(20)]
    public string ColorHex { get; set; } = "#38bdf8";

    public int DisplayOrder { get; set; } = 1;
}

public class UpsertSubjectModuleRequest
{
    [Required]
    public int TechnologyId { get; set; }

    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(600)]
    public string Description { get; set; } = string.Empty;

    public int DisplayOrder { get; set; } = 1;
}

public record TopicEvidenceDto(
    bool HasStudyEvidence,
    bool HasUnderstandingEvidence,
    bool HasPracticeEvidence,
    bool HasRecallEvidence,
    bool HasAppliedEvidence,
    int EvidenceScorePercent,
    bool MeetsMasteryCriteria,
    TopicStatus RecommendedStatus,
    List<string> MissingForMastery,
    List<string> GapWarnings
);

public record TopicSummaryDto(
    int Id,
    string Name,
    string Slug,
    string Description,
    int SectorId,
    string SectorName,
    string SectorColor,
    int TechnologyId,
    string TechnologyName,
    int? SubjectModuleId,
    string? SubjectModuleName,
    int? ParentTopicId,
    string? ParentTopicName,
    DifficultyLevel Difficulty,
    PriorityLevel Priority,
    TopicStatus Status,
    bool IsManualStatusOverride,
    string? ManualOverrideReason,
    int EstimatedMinutes,
    int ActualStudyMinutes,
    bool IsArchived,
    DateTime CreatedAtUtc,
    DateTime? StartedAtUtc,
    DateTime? CompletedAtUtc,
    int JournalCount,
    int PracticeCount,
    int AppliedProjectCount,
    DateTime? NextRevisionDueUtc,
    bool IsRevisionOverdue,
    int ConnectionCount,
    TopicEvidenceDto Evidence
);

public class UpsertTopicRequest
{
    [Required, MaxLength(180)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    [Required]
    public int SectorId { get; set; }

    [Required]
    public int TechnologyId { get; set; }

    public int? SubjectModuleId { get; set; }
    public int? ParentTopicId { get; set; }

    public DifficultyLevel Difficulty { get; set; } = DifficultyLevel.Intermediate;
    public PriorityLevel Priority { get; set; } = PriorityLevel.Medium;
    public TopicStatus Status { get; set; } = TopicStatus.NotStarted;
    public bool ForceManualStatusOverride { get; set; }
    public string? ManualOverrideReason { get; set; }

    [Range(5, 10000)]
    public int EstimatedMinutes { get; set; } = 60;

    public List<int>? PrerequisiteTopicIds { get; set; }
}

public class UpdateTopicStatusRequest
{
    public TopicStatus Status { get; set; }
    public bool ForceManualOverride { get; set; }
    public string? OverrideReason { get; set; }
}

public record TopicRelationshipDto(
    int Id,
    int SourceTopicId,
    string SourceTopicName,
    string SourceSectorName,
    int TargetTopicId,
    string TargetTopicName,
    string TargetSectorName,
    TopicRelationshipType RelationshipType,
    string? Label,
    int Strength,
    string? Notes,
    bool IsCrossSector
);

public class CreateRelationshipRequest
{
    [Required]
    public int SourceTopicId { get; set; }

    [Required]
    public int TargetTopicId { get; set; }

    public TopicRelationshipType RelationshipType { get; set; } = TopicRelationshipType.RelatedTo;

    [MaxLength(120)]
    public string? Label { get; set; }

    [Range(1, 5)]
    public int Strength { get; set; } = 3;

    [MaxLength(500)]
    public string? Notes { get; set; }
}

public record TopicDetailDto(
    TopicSummaryDto Topic,
    List<TopicRelationshipDto> OutgoingRelationships,
    List<TopicRelationshipDto> IncomingRelationships,
    List<StudySessionDto> StudySessions,
    List<JournalEntryDto> JournalEntries,
    List<PracticeRecordDto> PracticeRecords,
    List<PracticePromptDto> PracticePrompts,
    RevisionScheduleDto? RevisionSchedule,
    List<RevisionRecordDto> RevisionHistory,
    List<TopicProjectLinkDto> Projects,
    List<ResourceDto> Resources,
    List<CodeSnippetDto> CodeSnippets,
    List<DoubtRecordDto> Doubts
);

public record TopicProjectLinkDto(
    int ProjectId,
    string ProjectName,
    ProjectStatus ProjectStatus,
    TopicApplicationLevel ApplicationLevel,
    string SkillsDemonstrated,
    string ImplementationNotes
);

// ==================== LEARNING ROADMAP ====================

public record LearningPathStepDto(
    int Id,
    int TopicId,
    string StageTitle,
    int OrderIndex,
    bool IsRequired,
    string? Notes,
    TopicSummaryDto Topic,
    List<int> UnmetPrerequisiteTopicIds
);

public record LearningPathDto(
    int Id,
    string Name,
    string Description,
    string TargetRole,
    bool IsPredefined,
    bool IsActive,
    int EstimatedHours,
    int TotalTopics,
    int MasteredTopics,
    int InProgressTopics,
    double CompletionPercent,
    int TotalEstimatedMinutes,
    int TotalActualMinutes,
    List<LearningPathStepDto> Steps
);

public class UpsertLearningPathRequest
{
    [Required, MaxLength(180)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(120)]
    public string TargetRole { get; set; } = ".NET Full-Stack Developer";

    public bool IsActive { get; set; }
    public int EstimatedHours { get; set; } = 20;
}

public class AddTopicToPathRequest
{
    [Required]
    public int TopicId { get; set; }

    [MaxLength(120)]
    public string StageTitle { get; set; } = "Core Stage";

    public bool IsRequired { get; set; } = true;
    public string? Notes { get; set; }
}

public class ReorderPathStepsRequest
{
    public List<int> OrderedStepIds { get; set; } = new();
}

// ==================== STUDY TIMER & SESSIONS ====================

public record ActiveTimerStateDto(
    TimerMode Mode,
    TimerRunStatus Status,
    DateTime? StartedAtUtc,
    DateTime? LastResumedAtUtc,
    int ElapsedStudySeconds,
    int ElapsedBreakSeconds,
    int TargetDurationSeconds,
    int RemainingSeconds,
    int PomodoroWorkMinutes,
    int ShortBreakMinutes,
    int LongBreakMinutes,
    int CyclesBeforeLongBreak,
    int CurrentCycle,
    bool IsOnBreak,
    StudySessionType SessionType,
    int? TechnologyId,
    int? ProjectId,
    List<int> SelectedTopicIds,
    string DraftNotes,
    string DraftOutcome,
    int FocusRating,
    DateTime ServerNowUtc
);

public class StartTimerRequest
{
    public TimerMode Mode { get; set; } = TimerMode.Pomodoro;
    public int TargetDurationMinutes { get; set; } = 25;
    public int PomodoroWorkMinutes { get; set; } = 25;
    public int ShortBreakMinutes { get; set; } = 5;
    public int LongBreakMinutes { get; set; } = 15;
    public int CyclesBeforeLongBreak { get; set; } = 4;
    public StudySessionType SessionType { get; set; } = StudySessionType.Learning;
    public int? TechnologyId { get; set; }
    public int? ProjectId { get; set; }
    public List<int> TopicIds { get; set; } = new();
    public string DraftNotes { get; set; } = string.Empty;
}

public class UpdateTimerDraftRequest
{
    public StudySessionType SessionType { get; set; } = StudySessionType.Learning;
    public int? TechnologyId { get; set; }
    public int? ProjectId { get; set; }
    public List<int> TopicIds { get; set; } = new();
    public string DraftNotes { get; set; } = string.Empty;
    public string DraftOutcome { get; set; } = string.Empty;

    [Range(1, 5)]
    public int FocusRating { get; set; } = 4;
}

public class StopTimerRequest
{
    public StudySessionType? SessionType { get; set; }
    public int? TechnologyId { get; set; }
    public int? ProjectId { get; set; }
    public List<int>? TopicIds { get; set; }
    public string? Notes { get; set; }
    public string? Outcome { get; set; }

    [Range(1, 5)]
    public int FocusRating { get; set; } = 4;
}

public record SessionTopicItemDto(int TopicId, string TopicName, string TechnologyName, int AllocatedMinutes);

public record StudySessionDto(
    int Id,
    DateTime SessionDateUtc,
    DateTime StartTimeUtc,
    DateTime EndTimeUtc,
    int DurationMinutes,
    int BreakMinutes,
    TimerMode TimerModeUsed,
    StudySessionType SessionType,
    int? TechnologyId,
    string? TechnologyName,
    int? ProjectId,
    string? ProjectName,
    int FocusRating,
    string Notes,
    string Outcome,
    bool IsManualEntry,
    bool IsDemo,
    List<SessionTopicItemDto> Topics
);

public class UpsertStudySessionRequest
{
    public DateTime StartTimeUtc { get; set; } = DateTime.UtcNow.AddMinutes(-30);
    public DateTime? EndTimeUtc { get; set; }

    [Range(1, 1440)]
    public int DurationMinutes { get; set; } = 30;

    [Range(0, 600)]
    public int BreakMinutes { get; set; }

    public TimerMode TimerModeUsed { get; set; } = TimerMode.Stopwatch;
    public StudySessionType SessionType { get; set; } = StudySessionType.Learning;
    public int? TechnologyId { get; set; }
    public int? ProjectId { get; set; }

    [Range(1, 5)]
    public int FocusRating { get; set; } = 4;

    [MaxLength(4000)]
    public string Notes { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Outcome { get; set; } = string.Empty;

    public List<int> TopicIds { get; set; } = new();
}

// ==================== KNOWLEDGE JOURNAL ====================

public record JournalVersionDto(
    int Id,
    int JournalEntryId,
    int VersionNumber,
    string Title,
    string SnapshotMarkdown,
    string SnapshotJson,
    int SelfEvaluationRating,
    string ChangeSummary,
    DateTime CreatedAtUtc
);

public record JournalEntryDto(
    int Id,
    int TopicId,
    string TopicName,
    string TechnologyName,
    string SectorName,
    string Title,
    string EntryMode,
    string PersonalExplanation,
    string HowItWorks,
    string WhyItIsUsed,
    string PracticalExamples,
    string CodeExamples,
    string CommonMistakes,
    string ConfusingAreas,
    string Questions,
    string KeyTakeaways,
    string FreeformContent,
    int SelfEvaluationRating,
    List<int> RelatedTopicIds,
    int CurrentVersionNumber,
    bool IsDemo,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc,
    List<JournalVersionDto> Versions
);

public class UpsertJournalEntryRequest
{
    [Required]
    public int TopicId { get; set; }

    [Required, MaxLength(220)]
    public string Title { get; set; } = string.Empty;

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

    [Range(1, 5)]
    public int SelfEvaluationRating { get; set; } = 3;

    public List<int> RelatedTopicIds { get; set; } = new();
    public bool IsAutosave { get; set; }
    public string? ChangeSummary { get; set; }
}

// ==================== PRACTICE & SELF-ASSESSMENT ====================

public record PracticePromptDto(
    int Id,
    int TopicId,
    string TopicName,
    string TechnologyName,
    PracticeType PracticeType,
    string PromptText,
    string ReferenceAnswer,
    List<string>? Options,
    int? CorrectOptionIndex,
    DifficultyLevel Difficulty,
    bool IsDemo
);

public class UpsertPracticePromptRequest
{
    [Required]
    public int TopicId { get; set; }

    public PracticeType PracticeType { get; set; } = PracticeType.QuestionAnswer;

    [Required, MaxLength(2000)]
    public string PromptText { get; set; } = string.Empty;

    [MaxLength(4000)]
    public string ReferenceAnswer { get; set; } = string.Empty;

    public List<string>? Options { get; set; }
    public int? CorrectOptionIndex { get; set; }
    public DifficultyLevel Difficulty { get; set; } = DifficultyLevel.Intermediate;
}

public record PracticeRecordDto(
    int Id,
    int TopicId,
    string TopicName,
    string TechnologyName,
    int? PracticePromptId,
    PracticeType PracticeType,
    DateTime PracticedAtUtc,
    string QuestionOrTask,
    string UserAnswer,
    PracticeOutcome Outcome,
    int? ObjectiveScorePercent,
    int SelfRating,
    string Mistakes,
    string WeakPoints,
    string Notes,
    string RecommendedNextAction,
    bool IsDemo
);

public class CreatePracticeRecordRequest
{
    [Required]
    public int TopicId { get; set; }

    public int? PracticePromptId { get; set; }
    public PracticeType PracticeType { get; set; } = PracticeType.QuestionAnswer;

    [Required, MaxLength(2000)]
    public string QuestionOrTask { get; set; } = string.Empty;

    [MaxLength(8000)]
    public string UserAnswer { get; set; } = string.Empty;

    public PracticeOutcome Outcome { get; set; } = PracticeOutcome.Passed;

    [Range(0, 100)]
    public int? ObjectiveScorePercent { get; set; }

    [Range(1, 5)]
    public int SelfRating { get; set; } = 3;

    [MaxLength(2000)]
    public string Mistakes { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string WeakPoints { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Notes { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? RecommendedNextAction { get; set; }
}

// ==================== REVISION & RETENTION ====================

public record RevisionScheduleDto(
    int Id,
    int TopicId,
    string TopicName,
    string TechnologyName,
    string SectorName,
    TopicStatus TopicStatus,
    int CurrentStepIndex,
    int CurrentIntervalDays,
    double EaseFactor,
    DateTime NextRevisionDueUtc,
    DateTime? LastRevisedAtUtc,
    int? LastRecallQuality,
    int ConsecutiveStruggles,
    int TotalRevisionsCompleted,
    bool IsOverdue,
    bool IsDueToday,
    string? KeyTakeawaysHint
);

public record RevisionRecordDto(
    int Id,
    int TopicId,
    string TopicName,
    string TechnologyName,
    DateTime RevisedAtUtc,
    string PromptTypeUsed,
    string RecallNotes,
    string ForgottenDetails,
    int RecallQuality,
    int PreviousIntervalDays,
    int NewIntervalDays,
    DateTime NextScheduledAtUtc,
    int DurationMinutes,
    bool IsDemo
);

public class CompleteRevisionRequest
{
    [Required]
    public int TopicId { get; set; }

    [MaxLength(120)]
    public string PromptTypeUsed { get; set; } = "Explain the concept without notes";

    [MaxLength(4000)]
    public string RecallNotes { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string ForgottenDetails { get; set; } = string.Empty;

    [Range(1, 5)]
    public int RecallQuality { get; set; } = 3;

    [Range(1, 180)]
    public int DurationMinutes { get; set; } = 10;
}

// ==================== PROJECTS & KANBAN ====================

public record ProjectTaskDto(
    int Id,
    int ProjectId,
    int? ParentTaskId,
    string Title,
    string Description,
    KanbanTaskStatus KanbanStatus,
    PriorityLevel Priority,
    DateTime? DeadlineUtc,
    int OrderIndex,
    DateTime? CompletedAtUtc
);

public record ProjectTopicDto(
    int TopicId,
    string TopicName,
    string TechnologyName,
    string SectorName,
    TopicStatus TopicStatus,
    TopicApplicationLevel ApplicationLevel,
    string SkillsDemonstrated,
    string ImplementationNotes
);

public record ProjectDto(
    int Id,
    string Name,
    ProjectCategory ProjectType,
    string Description,
    string Objectives,
    string TechnologyStack,
    string Features,
    string Requirements,
    DateTime? StartDateUtc,
    DateTime? TargetCompletionDateUtc,
    DateTime? ActualCompletionDateUtc,
    ProjectStatus Status,
    int ProgressPercent,
    string? GitHubUrl,
    string? DeploymentUrl,
    List<string> Screenshots,
    string BugsAndSolutions,
    string LessonsLearned,
    bool IsDemo,
    int TotalStudyMinutes,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc,
    List<ProjectTaskDto> Tasks,
    List<ProjectTopicDto> Topics
);

public class UpsertProjectRequest
{
    [Required, MaxLength(200)]
    public string Name { get; set; } = string.Empty;

    public ProjectCategory ProjectType { get; set; } = ProjectCategory.MiniProject;
    public string Description { get; set; } = string.Empty;
    public string Objectives { get; set; } = string.Empty;
    public string TechnologyStack { get; set; } = string.Empty;
    public string Features { get; set; } = string.Empty;
    public string Requirements { get; set; } = string.Empty;
    public DateTime? StartDateUtc { get; set; }
    public DateTime? TargetCompletionDateUtc { get; set; }
    public DateTime? ActualCompletionDateUtc { get; set; }
    public ProjectStatus Status { get; set; } = ProjectStatus.Planned;

    [Range(0, 100)]
    public int ManualProgressPercent { get; set; }

    public string? GitHubUrl { get; set; }
    public string? DeploymentUrl { get; set; }
    public List<string> Screenshots { get; set; } = new();
    public string BugsAndSolutions { get; set; } = string.Empty;
    public string LessonsLearned { get; set; } = string.Empty;
    public List<UpsertProjectTopicLinkRequest> TopicLinks { get; set; } = new();
}

public class UpsertProjectTopicLinkRequest
{
    public int TopicId { get; set; }
    public TopicApplicationLevel ApplicationLevel { get; set; } = TopicApplicationLevel.Applied;
    public string SkillsDemonstrated { get; set; } = string.Empty;
    public string ImplementationNotes { get; set; } = string.Empty;
}

public class UpsertProjectTaskRequest
{
    public int? ParentTaskId { get; set; }

    [Required, MaxLength(250)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(1500)]
    public string Description { get; set; } = string.Empty;

    public KanbanTaskStatus KanbanStatus { get; set; } = KanbanTaskStatus.ToDo;
    public PriorityLevel Priority { get; set; } = PriorityLevel.Medium;
    public DateTime? DeadlineUtc { get; set; }
    public int OrderIndex { get; set; }
}

// ==================== HIVE MIND KNOWLEDGE UNIVERSE ====================

public record HiveMindNodeDto(
    int Id,
    string Name,
    string Slug,
    int SectorId,
    string SectorName,
    string SectorColor,
    int TechnologyId,
    string TechnologyName,
    DifficultyLevel Difficulty,
    PriorityLevel Priority,
    TopicStatus Status,
    bool IsManualOverride,
    int ActualStudyMinutes,
    int EstimatedMinutes,
    int ConnectionCount,
    int AppliedProjectCount,
    int JournalCount,
    int PracticeCount,
    bool IsRevisionDue,
    bool IsRevisionOverdue,
    bool HasKnowledgeGap,
    List<string> GapReasons,
    int EvidenceScorePercent
);

public record HiveMindEdgeDto(
    int Id,
    int Source,
    int Target,
    string SourceName,
    string TargetName,
    TopicRelationshipType RelationshipType,
    string? Label,
    int Strength,
    bool IsCrossSector
);

public record KnowledgeGapInsightDto(
    int TopicId,
    string TopicName,
    string TechnologyName,
    string SectorName,
    string GapCategory,
    string Severity,
    string Explanation,
    string RecommendedAction
);

public record SectorCoverageDto(
    int SectorId,
    string SectorName,
    string ColorHex,
    int TotalTopics,
    int StartedOrMasteredTopics,
    int MasteredTopics,
    int AppliedTopics,
    double CoveragePercent,
    double MasteryPercent
);

public record HiveMindPayloadDto(
    List<HiveMindNodeDto> Nodes,
    List<HiveMindEdgeDto> Edges,
    List<SectorCoverageDto> SectorCoverage,
    List<KnowledgeGapInsightDto> KnowledgeGaps,
    int CrossSectorBridgeCount,
    int IsolatedTopicCount,
    int AppliedTopicCount
);

// ==================== LIBRARY, SEARCH, NOTIFICATIONS, SETTINGS ====================

public record ResourceDto(
    int Id,
    string Title,
    string UrlOrReference,
    string Description,
    ResourceCategory ResourceType,
    List<string> Tags,
    bool IsBookmarked,
    bool IsDemo,
    DateTime CreatedAtUtc,
    List<TopicRefDto> Topics
);

public record TopicRefDto(int TopicId, string TopicName, string TechnologyName);

public class UpsertResourceRequest
{
    [Required, MaxLength(250)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(1000)]
    public string UrlOrReference { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;
    public ResourceCategory ResourceType { get; set; } = ResourceCategory.OfficialDocs;
    public List<string> Tags { get; set; } = new();
    public bool IsBookmarked { get; set; }
    public List<int> TopicIds { get; set; } = new();
}

public record CodeSnippetDto(
    int Id,
    string Title,
    string Description,
    string Language,
    string Code,
    List<string> Tags,
    bool IsDemo,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc,
    List<TopicRefDto> Topics
);

public class UpsertCodeSnippetRequest
{
    [Required, MaxLength(220)]
    public string Title { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;

    [Required, MaxLength(50)]
    public string Language { get; set; } = "csharp";

    [Required]
    public string Code { get; set; } = string.Empty;

    public List<string> Tags { get; set; } = new();
    public List<int> TopicIds { get; set; } = new();
}

public record DoubtRecordDto(
    int Id,
    int? TopicId,
    string? TopicName,
    string? TechnologyName,
    string Question,
    string Description,
    string Attempts,
    string PossibleSolutions,
    string FinalExplanation,
    List<int> RelatedResourceIds,
    DoubtStatus Status,
    bool IsDemo,
    DateTime CreatedAtUtc,
    DateTime? ResolvedAtUtc,
    DateTime UpdatedAtUtc
);

public class UpsertDoubtRequest
{
    public int? TopicId { get; set; }

    [Required, MaxLength(400)]
    public string Question { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;
    public string Attempts { get; set; } = string.Empty;
    public string PossibleSolutions { get; set; } = string.Empty;
    public string FinalExplanation { get; set; } = string.Empty;
    public List<int> RelatedResourceIds { get; set; } = new();
    public DoubtStatus Status { get; set; } = DoubtStatus.Open;
}

public record LearningChangelogDto(
    int Id,
    string EventType,
    string Title,
    string Summary,
    int? TopicId,
    string? TopicName,
    int? ProjectId,
    string? ProjectName,
    bool IsDemo,
    DateTime OccurredAtUtc
);

public record LearningGoalDto(
    int Id,
    string Title,
    string Description,
    GoalCategory PeriodOrCategory,
    int TargetValue,
    int CurrentValue,
    string Unit,
    double ProgressPercent,
    DateTime? DeadlineUtc,
    bool IsCompleted,
    bool IsDemo
);

public class UpsertGoalRequest
{
    [Required, MaxLength(220)]
    public string Title { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;
    public GoalCategory PeriodOrCategory { get; set; } = GoalCategory.WeeklyStudyMinutes;

    [Range(1, 100000)]
    public int TargetValue { get; set; } = 600;

    public int CurrentCustomValue { get; set; }
    public string Unit { get; set; } = "minutes";
    public DateTime? DeadlineUtc { get; set; }
    public bool IsCompleted { get; set; }
}

public record MilestoneDto(
    int Id,
    string Title,
    string Description,
    string Category,
    int TargetThreshold,
    int CurrentProgress,
    bool IsAchieved,
    DateTime? AchievedAtUtc
);

public record GlobalSearchHitDto(
    string Category,
    int Id,
    string Title,
    string Subtitle,
    string Route,
    string? StatusOrTag
);

public record NotificationReminderDto(
    string Id,
    string Category,
    string Severity,
    string Title,
    string Detail,
    string Route,
    DateTime? DueAtUtc
);
