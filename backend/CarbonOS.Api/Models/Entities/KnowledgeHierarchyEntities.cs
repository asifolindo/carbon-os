using System.ComponentModel.DataAnnotations;
using CarbonOS.Api.Models.Enums;

namespace CarbonOS.Api.Models.Entities;

public class Sector : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string Slug { get; set; } = string.Empty;

    [MaxLength(600)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(20)]
    public string ColorHex { get; set; } = "#5df0a8";

    [MaxLength(50)]
    public string IconName { get; set; } = "Layers";

    public int DisplayOrder { get; set; }
    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<Technology> Technologies { get; set; } = new List<Technology>();
    public ICollection<Topic> Topics { get; set; } = new List<Topic>();
}

public class Technology : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int SectorId { get; set; }
    public Sector? Sector { get; set; }

    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string Slug { get; set; } = string.Empty;

    [MaxLength(600)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(100)]
    public string Category { get; set; } = "Core";

    [MaxLength(20)]
    public string ColorHex { get; set; } = "#38bdf8";

    public int DisplayOrder { get; set; }
    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<SubjectModule> SubjectModules { get; set; } = new List<SubjectModule>();
    public ICollection<Topic> Topics { get; set; } = new List<Topic>();
    public ICollection<StudySession> StudySessions { get; set; } = new List<StudySession>();
}

public class SubjectModule : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int TechnologyId { get; set; }
    public Technology? Technology { get; set; }

    [Required, MaxLength(150)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(600)]
    public string Description { get; set; } = string.Empty;

    public int DisplayOrder { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<Topic> Topics { get; set; } = new List<Topic>();
}

/// <summary>
/// Central source of truth for all technical concepts across Carbon OS.
/// Every module (Roadmap, Timer, Journal, Practice, Revision, Projects, Library, Hive Mind, Analytics)
/// references this single central Topic entity.
/// </summary>
public class Topic : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(180)]
    public string Name { get; set; } = string.Empty;

    [Required, MaxLength(200)]
    public string Slug { get; set; } = string.Empty;

    [MaxLength(2000)]
    public string Description { get; set; } = string.Empty;

    public int SectorId { get; set; }
    public Sector? Sector { get; set; }

    public int TechnologyId { get; set; }
    public Technology? Technology { get; set; }

    public int? SubjectModuleId { get; set; }
    public SubjectModule? SubjectModule { get; set; }

    public int? ParentTopicId { get; set; }
    public Topic? ParentTopic { get; set; }
    public ICollection<Topic> ChildTopics { get; set; } = new List<Topic>();

    public DifficultyLevel Difficulty { get; set; } = DifficultyLevel.Beginner;
    public PriorityLevel Priority { get; set; } = PriorityLevel.Medium;
    public TopicStatus Status { get; set; } = TopicStatus.NotStarted;

    /// <summary>
    /// Distinguishes manual user override from measured evidence-backed status.
    /// </summary>
    public bool IsManualStatusOverride { get; set; }

    [MaxLength(400)]
    public string? ManualOverrideReason { get; set; }

    public int EstimatedMinutes { get; set; } = 60;
    public int ActualStudyMinutes { get; set; }
    public bool IsArchived { get; set; }
    public bool IsDemo { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? StartedAtUtc { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;

    public RevisionSchedule? RevisionSchedule { get; set; }

    public ICollection<TopicRelationship> OutgoingRelationships { get; set; } = new List<TopicRelationship>();
    public ICollection<TopicRelationship> IncomingRelationships { get; set; } = new List<TopicRelationship>();
    public ICollection<LearningPathTopic> LearningPathTopics { get; set; } = new List<LearningPathTopic>();
    public ICollection<SessionTopic> SessionTopics { get; set; } = new List<SessionTopic>();
    public ICollection<JournalEntry> JournalEntries { get; set; } = new List<JournalEntry>();
    public ICollection<PracticePrompt> PracticePrompts { get; set; } = new List<PracticePrompt>();
    public ICollection<PracticeRecord> PracticeRecords { get; set; } = new List<PracticeRecord>();
    public ICollection<RevisionRecord> RevisionRecords { get; set; } = new List<RevisionRecord>();
    public ICollection<ProjectTopic> ProjectTopics { get; set; } = new List<ProjectTopic>();
    public ICollection<ResourceTopic> ResourceTopics { get; set; } = new List<ResourceTopic>();
    public ICollection<SnippetTopic> SnippetTopics { get; set; } = new List<SnippetTopic>();
    public ICollection<DoubtRecord> DoubtRecords { get; set; } = new List<DoubtRecord>();
}

public class TopicRelationship : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    public int SourceTopicId { get; set; }
    public Topic? SourceTopic { get; set; }

    public int TargetTopicId { get; set; }
    public Topic? TargetTopic { get; set; }

    public TopicRelationshipType RelationshipType { get; set; } = TopicRelationshipType.RelatedTo;

    [MaxLength(120)]
    public string? Label { get; set; }

    public int Strength { get; set; } = 3;

    [MaxLength(500)]
    public string? Notes { get; set; }

    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class LearningPath : ITenantEntity
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(180)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string Description { get; set; } = string.Empty;

    [MaxLength(120)]
    public string TargetRole { get; set; } = ".NET Full-Stack Developer";

    public bool IsPredefined { get; set; }
    public bool IsActive { get; set; }
    public int EstimatedHours { get; set; }
    public bool IsDemo { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<LearningPathTopic> PathTopics { get; set; } = new List<LearningPathTopic>();
}

public class LearningPathTopic
{
    public int Id { get; set; }

    public int LearningPathId { get; set; }
    public LearningPath? LearningPath { get; set; }

    public int TopicId { get; set; }
    public Topic? Topic { get; set; }

    [MaxLength(120)]
    public string StageTitle { get; set; } = "Core Stage";

    public int OrderIndex { get; set; }
    public bool IsRequired { get; set; } = true;

    [MaxLength(400)]
    public string? Notes { get; set; }
}
