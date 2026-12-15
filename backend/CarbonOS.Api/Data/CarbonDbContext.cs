using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Data;

public class CarbonDbContext : DbContext
{
    private readonly ICurrentUserService? _currentUser;

    public CarbonDbContext(
        DbContextOptions<CarbonDbContext> options,
        ICurrentUserService? currentUser = null) : base(options)
    {
        _currentUser = currentUser;
    }

    private int CurrentUserId => _currentUser?.UserId ?? 1;

    public DbSet<AppUser> Users => Set<AppUser>();

    public DbSet<Sector> Sectors => Set<Sector>();
    public DbSet<Technology> Technologies => Set<Technology>();
    public DbSet<SubjectModule> SubjectModules => Set<SubjectModule>();
    public DbSet<Topic> Topics => Set<Topic>();
    public DbSet<TopicRelationship> TopicRelationships => Set<TopicRelationship>();
    public DbSet<LearningPath> LearningPaths => Set<LearningPath>();
    public DbSet<LearningPathTopic> LearningPathTopics => Set<LearningPathTopic>();

    public DbSet<ActiveTimerState> ActiveTimerStates => Set<ActiveTimerState>();
    public DbSet<StudySession> StudySessions => Set<StudySession>();
    public DbSet<SessionTopic> SessionTopics => Set<SessionTopic>();

    public DbSet<JournalEntry> JournalEntries => Set<JournalEntry>();
    public DbSet<JournalVersion> JournalVersions => Set<JournalVersion>();

    public DbSet<PracticePrompt> PracticePrompts => Set<PracticePrompt>();
    public DbSet<PracticeRecord> PracticeRecords => Set<PracticeRecord>();

    public DbSet<RevisionSchedule> RevisionSchedules => Set<RevisionSchedule>();
    public DbSet<RevisionRecord> RevisionRecords => Set<RevisionRecord>();

    public DbSet<Project> Projects => Set<Project>();
    public DbSet<ProjectTask> ProjectTasks => Set<ProjectTask>();
    public DbSet<ProjectTopic> ProjectTopics => Set<ProjectTopic>();

    public DbSet<Resource> Resources => Set<Resource>();
    public DbSet<ResourceTopic> ResourceTopics => Set<ResourceTopic>();
    public DbSet<CodeSnippet> CodeSnippets => Set<CodeSnippet>();
    public DbSet<SnippetTopic> SnippetTopics => Set<SnippetTopic>();
    public DbSet<DoubtRecord> DoubtRecords => Set<DoubtRecord>();
    public DbSet<LearningChangelog> LearningChangelogs => Set<LearningChangelog>();

    public DbSet<LearningGoal> LearningGoals => Set<LearningGoal>();
    public DbSet<Milestone> Milestones => Set<Milestone>();
    public DbSet<UserSettings> UserSettings => Set<UserSettings>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Store enums as readable strings and enforce UTC DateTimeKind across all providers (PostgreSQL timestamptz safety)
        var utcConverter = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime, DateTime>(
            v => v.Kind == DateTimeKind.Utc ? v : (v.Kind == DateTimeKind.Local ? v.ToUniversalTime() : DateTime.SpecifyKind(v, DateTimeKind.Utc)),
            v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

        var nullableUtcConverter = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTime?, DateTime?>(
            v => !v.HasValue ? null : (v.Value.Kind == DateTimeKind.Utc ? v.Value : (v.Value.Kind == DateTimeKind.Local ? v.Value.ToUniversalTime() : DateTime.SpecifyKind(v.Value, DateTimeKind.Utc))),
            v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : null);

        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            foreach (var property in entityType.GetProperties())
            {
                if (property.ClrType.IsEnum)
                {
                    var converterType = typeof(Microsoft.EntityFrameworkCore.Storage.ValueConversion.EnumToStringConverter<>)
                        .MakeGenericType(property.ClrType);
                    var converter = (Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter)
                        Activator.CreateInstance(converterType)!;
                    property.SetValueConverter(converter);
                    property.SetMaxLength(50);
                }
                else if (property.ClrType == typeof(DateTime))
                {
                    property.SetValueConverter(utcConverter);
                }
                else if (property.ClrType == typeof(DateTime?))
                {
                    property.SetValueConverter(nullableUtcConverter);
                }
            }
        }

        modelBuilder.Entity<AppUser>(e =>
        {
            e.HasIndex(x => x.Email).IsUnique();
        });

        modelBuilder.Entity<Sector>(e =>
        {
            e.HasIndex(x => new { x.UserId, x.Name }).IsUnique();
            e.HasIndex(x => new { x.UserId, x.Slug }).IsUnique();
            e.HasQueryFilter(x => x.UserId == CurrentUserId);
        });

        modelBuilder.Entity<Technology>(e =>
        {
            e.HasIndex(x => new { x.SectorId, x.Name }).IsUnique();
            e.HasIndex(x => new { x.UserId, x.Slug }).IsUnique();
            e.HasQueryFilter(x => x.UserId == CurrentUserId);
            e.HasOne(x => x.Sector)
                .WithMany(s => s.Technologies)
                .HasForeignKey(x => x.SectorId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<SubjectModule>(e =>
        {
            e.HasIndex(x => new { x.TechnologyId, x.Name }).IsUnique();
            e.HasQueryFilter(x => x.UserId == CurrentUserId);
            e.HasOne(x => x.Technology)
                .WithMany(t => t.SubjectModules)
                .HasForeignKey(x => x.TechnologyId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Topic>(e =>
        {
            e.HasIndex(x => new { x.UserId, x.Slug }).IsUnique();
            e.HasIndex(x => new { x.TechnologyId, x.Name }).IsUnique();
            e.HasIndex(x => x.Status);
            e.HasIndex(x => x.IsArchived);
            e.HasQueryFilter(x => x.UserId == CurrentUserId);

            e.HasOne(x => x.Sector)
                .WithMany(s => s.Topics)
                .HasForeignKey(x => x.SectorId)
                .OnDelete(DeleteBehavior.Restrict);

            e.HasOne(x => x.Technology)
                .WithMany(t => t.Topics)
                .HasForeignKey(x => x.TechnologyId)
                .OnDelete(DeleteBehavior.Restrict);

            e.HasOne(x => x.SubjectModule)
                .WithMany(m => m.Topics)
                .HasForeignKey(x => x.SubjectModuleId)
                .OnDelete(DeleteBehavior.SetNull);

            e.HasOne(x => x.ParentTopic)
                .WithMany(p => p.ChildTopics)
                .HasForeignKey(x => x.ParentTopicId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<TopicRelationship>(e =>
        {
            e.HasIndex(x => new { x.SourceTopicId, x.TargetTopicId, x.RelationshipType }).IsUnique();

            e.HasOne(x => x.SourceTopic)
                .WithMany(t => t.OutgoingRelationships)
                .HasForeignKey(x => x.SourceTopicId)
                .OnDelete(DeleteBehavior.NoAction);

            e.HasOne(x => x.TargetTopic)
                .WithMany(t => t.IncomingRelationships)
                .HasForeignKey(x => x.TargetTopicId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<LearningPathTopic>(e =>
        {
            e.HasIndex(x => new { x.LearningPathId, x.TopicId }).IsUnique();

            e.HasOne(x => x.LearningPath)
                .WithMany(p => p.PathTopics)
                .HasForeignKey(x => x.LearningPathId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasOne(x => x.Topic)
                .WithMany(t => t.LearningPathTopics)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<StudySession>(e =>
        {
            e.HasIndex(x => x.SessionDateUtc);

            e.HasOne(x => x.Technology)
                .WithMany(t => t.StudySessions)
                .HasForeignKey(x => x.TechnologyId)
                .OnDelete(DeleteBehavior.SetNull);

            e.HasOne(x => x.Project)
                .WithMany(p => p.StudySessions)
                .HasForeignKey(x => x.ProjectId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<SessionTopic>(e =>
        {
            e.HasKey(x => new { x.StudySessionId, x.TopicId });

            e.HasOne(x => x.StudySession)
                .WithMany(s => s.SessionTopics)
                .HasForeignKey(x => x.StudySessionId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasOne(x => x.Topic)
                .WithMany(t => t.SessionTopics)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<JournalEntry>(e =>
        {
            e.HasIndex(x => x.TopicId);
            e.HasOne(x => x.Topic)
                .WithMany(t => t.JournalEntries)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<JournalVersion>(e =>
        {
            e.HasIndex(x => new { x.JournalEntryId, x.VersionNumber }).IsUnique();
            e.HasOne(x => x.JournalEntry)
                .WithMany(j => j.Versions)
                .HasForeignKey(x => x.JournalEntryId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PracticePrompt>(e =>
        {
            e.HasOne(x => x.Topic)
                .WithMany(t => t.PracticePrompts)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PracticeRecord>(e =>
        {
            e.HasIndex(x => x.PracticedAtUtc);
            e.HasOne(x => x.Topic)
                .WithMany(t => t.PracticeRecords)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasOne(x => x.PracticePrompt)
                .WithMany()
                .HasForeignKey(x => x.PracticePromptId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<RevisionSchedule>(e =>
        {
            e.HasIndex(x => x.TopicId).IsUnique();
            e.HasIndex(x => x.NextRevisionDueUtc);
            e.HasOne(x => x.Topic)
                .WithOne(t => t.RevisionSchedule)
                .HasForeignKey<RevisionSchedule>(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<RevisionRecord>(e =>
        {
            e.HasIndex(x => x.RevisedAtUtc);
            e.HasOne(x => x.Topic)
                .WithMany(t => t.RevisionRecords)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ProjectTask>(e =>
        {
            e.HasOne(x => x.Project)
                .WithMany(p => p.Tasks)
                .HasForeignKey(x => x.ProjectId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasOne(x => x.ParentTask)
                .WithMany(p => p.Subtasks)
                .HasForeignKey(x => x.ParentTaskId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<ProjectTopic>(e =>
        {
            e.HasKey(x => new { x.ProjectId, x.TopicId });

            e.HasOne(x => x.Project)
                .WithMany(p => p.ProjectTopics)
                .HasForeignKey(x => x.ProjectId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasOne(x => x.Topic)
                .WithMany(t => t.ProjectTopics)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ResourceTopic>(e =>
        {
            e.HasKey(x => new { x.ResourceId, x.TopicId });

            e.HasOne(x => x.Resource)
                .WithMany(r => r.ResourceTopics)
                .HasForeignKey(x => x.ResourceId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasOne(x => x.Topic)
                .WithMany(t => t.ResourceTopics)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SnippetTopic>(e =>
        {
            e.HasKey(x => new { x.CodeSnippetId, x.TopicId });

            e.HasOne(x => x.CodeSnippet)
                .WithMany(s => s.SnippetTopics)
                .HasForeignKey(x => x.CodeSnippetId)
                .OnDelete(DeleteBehavior.Cascade);

            e.HasOne(x => x.Topic)
                .WithMany(t => t.SnippetTopics)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<DoubtRecord>(e =>
        {
            e.HasOne(x => x.Topic)
                .WithMany(t => t.DoubtRecords)
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<LearningChangelog>(e =>
        {
            e.HasIndex(x => x.OccurredAtUtc);
            e.HasQueryFilter(x => x.UserId == CurrentUserId);

            e.HasOne(x => x.Topic)
                .WithMany()
                .HasForeignKey(x => x.TopicId)
                .OnDelete(DeleteBehavior.SetNull);

            e.HasOne(x => x.Project)
                .WithMany()
                .HasForeignKey(x => x.ProjectId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        // Tenant isolation query filters for remaining multi-user entities & child join tables
        modelBuilder.Entity<TopicRelationship>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<LearningPath>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<LearningPathTopic>().HasQueryFilter(x => x.LearningPath != null && x.LearningPath.UserId == CurrentUserId);
        modelBuilder.Entity<ActiveTimerState>(e =>
        {
            e.HasIndex(x => x.UserId).IsUnique();
            e.HasQueryFilter(x => x.UserId == CurrentUserId);
        });
        modelBuilder.Entity<StudySession>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<SessionTopic>().HasQueryFilter(x => x.StudySession != null && x.StudySession.UserId == CurrentUserId);
        modelBuilder.Entity<JournalEntry>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<JournalVersion>().HasQueryFilter(x => x.JournalEntry != null && x.JournalEntry.UserId == CurrentUserId);
        modelBuilder.Entity<PracticePrompt>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<PracticeRecord>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<RevisionSchedule>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<RevisionRecord>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<Project>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<ProjectTask>().HasQueryFilter(x => x.Project != null && x.Project.UserId == CurrentUserId);
        modelBuilder.Entity<ProjectTopic>().HasQueryFilter(x => x.Project != null && x.Project.UserId == CurrentUserId);
        modelBuilder.Entity<Resource>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<ResourceTopic>().HasQueryFilter(x => x.Resource != null && x.Resource.UserId == CurrentUserId);
        modelBuilder.Entity<CodeSnippet>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<SnippetTopic>().HasQueryFilter(x => x.CodeSnippet != null && x.CodeSnippet.UserId == CurrentUserId);
        modelBuilder.Entity<DoubtRecord>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<LearningGoal>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<Milestone>().HasQueryFilter(x => x.UserId == CurrentUserId);
        modelBuilder.Entity<UserSettings>(e =>
        {
            e.HasIndex(x => x.UserId).IsUnique();
            e.HasQueryFilter(x => x.UserId == CurrentUserId);
        });
    }

    public override int SaveChanges()
    {
        StampTenantUserIds();
        NormalizeUtcDateTimes();
        return base.SaveChanges();
    }

    public override Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        StampTenantUserIds();
        NormalizeUtcDateTimes();
        return base.SaveChangesAsync(cancellationToken);
    }

    private void StampTenantUserIds()
    {
        foreach (var entry in ChangeTracker.Entries<ITenantEntity>())
        {
            if (entry.State == EntityState.Added && entry.Entity.UserId <= 0)
            {
                entry.Entity.UserId = CurrentUserId;
            }
        }
    }

    /// <summary>
    /// Ensures every DateTime / DateTime? written to EF Core has DateTimeKind.Utc
    /// so PostgreSQL (Npgsql 'timestamp with time zone') never throws on Unspecified/Local kinds.
    /// </summary>
    private void NormalizeUtcDateTimes()
    {
        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.State != EntityState.Added && entry.State != EntityState.Modified)
            {
                continue;
            }

            foreach (var prop in entry.Properties)
            {
                if (prop.CurrentValue is DateTime dt && dt.Kind != DateTimeKind.Utc)
                {
                    var normalized = dt.Kind == DateTimeKind.Local
                        ? dt.ToUniversalTime()
                        : DateTime.SpecifyKind(dt, DateTimeKind.Utc);
                    prop.Metadata.PropertyInfo?.SetValue(entry.Entity, normalized);
                }
            }
        }
    }
}
