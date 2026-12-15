using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Services;

public class DataManagementService
{
    private readonly CarbonDbContext _db;
    private readonly ICurrentUserService? _currentUser;
    private readonly TemplateOnboardingService _onboarding;

    public DataManagementService(
        CarbonDbContext db,
        ICurrentUserService? currentUser = null,
        TemplateOnboardingService? onboarding = null)
    {
        _db = db;
        _currentUser = currentUser;
        _onboarding = onboarding ?? new TemplateOnboardingService(db);
    }

    public async Task<bool> HasDemoDataAsync()
    {
        return await _db.StudySessions.AnyAsync(x => x.IsDemo)
            || await _db.JournalEntries.AnyAsync(x => x.IsDemo)
            || await _db.PracticeRecords.AnyAsync(x => x.IsDemo)
            || await _db.Projects.AnyAsync(x => x.IsDemo);
    }

    /// <summary>
    /// Removes all demonstration activity records (sessions, journal entries, practice records,
    /// revision history, demo projects, demo doubts/snippets/resources/goals/changelog) while
    /// preserving the user's real records AND the 8-sector .NET Full-Stack curriculum structure.
    /// </summary>
    public async Task<int> ClearDemoActivityAsync()
    {
        var removed = 0;

        var demoSessions = await _db.StudySessions.Where(x => x.IsDemo).ToListAsync();
        removed += demoSessions.Count;
        _db.StudySessions.RemoveRange(demoSessions);

        var demoJournals = await _db.JournalEntries.Where(x => x.IsDemo).ToListAsync();
        removed += demoJournals.Count;
        _db.JournalEntries.RemoveRange(demoJournals);

        var demoPractices = await _db.PracticeRecords.Where(x => x.IsDemo).ToListAsync();
        removed += demoPractices.Count;
        _db.PracticeRecords.RemoveRange(demoPractices);

        var demoRevisions = await _db.RevisionRecords.Where(x => x.IsDemo).ToListAsync();
        removed += demoRevisions.Count;
        _db.RevisionRecords.RemoveRange(demoRevisions);

        var demoProjects = await _db.Projects.Where(x => x.IsDemo).ToListAsync();
        removed += demoProjects.Count;
        _db.Projects.RemoveRange(demoProjects);

        var demoDoubts = await _db.DoubtRecords.Where(x => x.IsDemo).ToListAsync();
        removed += demoDoubts.Count;
        _db.DoubtRecords.RemoveRange(demoDoubts);

        var demoLogs = await _db.LearningChangelogs.Where(x => x.IsDemo).ToListAsync();
        removed += demoLogs.Count;
        _db.LearningChangelogs.RemoveRange(demoLogs);

        await _db.SaveChangesAsync();

        // Recalculate all topic study minutes from remaining non-demo sessions
        var sums = await _db.SessionTopics
            .GroupBy(st => st.TopicId)
            .Select(g => new { TopicId = g.Key, Minutes = g.Sum(x => x.AllocatedMinutes) })
            .ToDictionaryAsync(x => x.TopicId, x => x.Minutes);

        var topics = await _db.Topics.ToListAsync();
        foreach (var t in topics)
        {
            t.ActualStudyMinutes = sums.TryGetValue(t.Id, out var mins) ? mins : 0;
        }
        await _db.SaveChangesAsync();

        return removed;
    }

    public async Task<CarbonBackupBundle> ExportBackupAsync()
    {
        var exportedSettings = await _db.UserSettings.AsNoTracking().FirstOrDefaultAsync();
        if (exportedSettings != null)
        {
            // Never leak Personal Access Tokens into portable JSON export files
            exportedSettings.GitHubPersonalAccessToken = null;
        }

        return new CarbonBackupBundle
        {
            ExportedAtUtc = DateTime.UtcNow,
            SchemaVersion = "1.0",
            Settings = exportedSettings,
            Sectors = await _db.Sectors.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            Technologies = await _db.Technologies.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            SubjectModules = await _db.SubjectModules.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            Topics = await _db.Topics.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            TopicRelationships = await _db.TopicRelationships.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            LearningPaths = await _db.LearningPaths.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            LearningPathTopics = await _db.LearningPathTopics.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            StudySessions = await _db.StudySessions.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            SessionTopics = await _db.SessionTopics.AsNoTracking().ToListAsync(),
            JournalEntries = await _db.JournalEntries.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            JournalVersions = await _db.JournalVersions.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            PracticePrompts = await _db.PracticePrompts.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            PracticeRecords = await _db.PracticeRecords.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            RevisionSchedules = await _db.RevisionSchedules.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            RevisionRecords = await _db.RevisionRecords.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            Projects = await _db.Projects.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            ProjectTasks = await _db.ProjectTasks.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            ProjectTopics = await _db.ProjectTopics.AsNoTracking().ToListAsync(),
            Resources = await _db.Resources.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            ResourceTopics = await _db.ResourceTopics.AsNoTracking().ToListAsync(),
            CodeSnippets = await _db.CodeSnippets.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            SnippetTopics = await _db.SnippetTopics.AsNoTracking().ToListAsync(),
            DoubtRecords = await _db.DoubtRecords.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            LearningGoals = await _db.LearningGoals.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            Milestones = await _db.Milestones.AsNoTracking().OrderBy(x => x.Id).ToListAsync(),
            LearningChangelogs = await _db.LearningChangelogs.AsNoTracking().OrderBy(x => x.Id).ToListAsync()
        };
    }

    public async Task ResetToStarterSeedAsync()
    {
        await WipeAllDomainTablesAsync();

        var userId = _currentUser?.UserId ?? 1;
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (userId == 1 && (user == null || user.Email == "local@carbon.os"))
        {
            await DatabaseSeeder.SeedAsync(_db);
        }
        else
        {
            var template = string.IsNullOrWhiteSpace(user?.ActiveTemplate)
                ? "dotnet-fullstack"
                : user!.ActiveTemplate;
            await _onboarding.SeedTemplateForUserAsync(userId, template);
        }
    }

    public async Task ImportBackupAsync(CarbonBackupBundle bundle)
    {
        if (bundle.Sectors == null || bundle.Topics == null)
        {
            throw new ArgumentException("Invalid backup file: missing Sectors or Topics collections.");
        }

        await WipeAllDomainTablesAsync();

        if (bundle.Settings != null)
        {
            var existing = await _db.UserSettings.FirstOrDefaultAsync();
            if (existing != null) _db.UserSettings.Remove(existing);
            await _db.SaveChangesAsync();

            bundle.Settings.Id = 0;
            bundle.Settings.UserId = 0;
            _db.UserSettings.Add(bundle.Settings);
            await _db.SaveChangesAsync();
        }

        // Map old IDs to newly inserted IDs so relational integrity works seamlessly across SQL Server / PostgreSQL IDENTITY columns
        var sectorIdMap = new Dictionary<int, int>();
        foreach (var s in bundle.Sectors)
        {
            var oldId = s.Id;
            s.Id = 0;
            s.UserId = 0;
            s.Technologies = new List<Technology>();
            s.Topics = new List<Topic>();
            _db.Sectors.Add(s);
            await _db.SaveChangesAsync();
            sectorIdMap[oldId] = s.Id;
        }

        var techIdMap = new Dictionary<int, int>();
        foreach (var t in bundle.Technologies)
        {
            var oldId = t.Id;
            t.Id = 0;
            t.UserId = 0;
            t.SectorId = sectorIdMap[t.SectorId];
            t.Sector = null;
            t.SubjectModules = new List<SubjectModule>();
            t.Topics = new List<Topic>();
            t.StudySessions = new List<StudySession>();
            _db.Technologies.Add(t);
            await _db.SaveChangesAsync();
            techIdMap[oldId] = t.Id;
        }

        var modIdMap = new Dictionary<int, int>();
        foreach (var m in bundle.SubjectModules)
        {
            var oldId = m.Id;
            m.Id = 0;
            m.UserId = 0;
            m.TechnologyId = techIdMap[m.TechnologyId];
            m.Technology = null;
            m.Topics = new List<Topic>();
            _db.SubjectModules.Add(m);
            await _db.SaveChangesAsync();
            modIdMap[oldId] = m.Id;
        }

        var topicIdMap = new Dictionary<int, int>();
        var parentFixups = new List<(int NewTopicId, int OldParentId)>();
        foreach (var top in bundle.Topics)
        {
            var oldId = top.Id;
            var oldParent = top.ParentTopicId;
            top.Id = 0;
            top.UserId = 0;
            top.ParentTopicId = null;
            top.SectorId = sectorIdMap[top.SectorId];
            top.TechnologyId = techIdMap[top.TechnologyId];
            top.SubjectModuleId = top.SubjectModuleId.HasValue && modIdMap.TryGetValue(top.SubjectModuleId.Value, out var mid) ? mid : null;
            ClearTopicNavigations(top);
            _db.Topics.Add(top);
            await _db.SaveChangesAsync();
            topicIdMap[oldId] = top.Id;
            if (oldParent.HasValue)
            {
                parentFixups.Add((top.Id, oldParent.Value));
            }
        }

        foreach (var (newId, oldParentId) in parentFixups)
        {
            if (topicIdMap.TryGetValue(oldParentId, out var mappedParent))
            {
                var tracked = await _db.Topics.FindAsync(newId);
                if (tracked != null) tracked.ParentTopicId = mappedParent;
            }
        }
        await _db.SaveChangesAsync();

        foreach (var rel in bundle.TopicRelationships)
        {
            if (topicIdMap.TryGetValue(rel.SourceTopicId, out var src) && topicIdMap.TryGetValue(rel.TargetTopicId, out var dst))
            {
                rel.Id = 0;
                rel.UserId = 0;
                rel.SourceTopicId = src;
                rel.TargetTopicId = dst;
                rel.SourceTopic = null;
                rel.TargetTopic = null;
                _db.TopicRelationships.Add(rel);
            }
        }
        await _db.SaveChangesAsync();

        var pathIdMap = new Dictionary<int, int>();
        foreach (var lp in bundle.LearningPaths)
        {
            var oldId = lp.Id;
            lp.Id = 0;
            lp.UserId = 0;
            lp.PathTopics = new List<LearningPathTopic>();
            _db.LearningPaths.Add(lp);
            await _db.SaveChangesAsync();
            pathIdMap[oldId] = lp.Id;
        }

        foreach (var lpt in bundle.LearningPathTopics)
        {
            if (pathIdMap.TryGetValue(lpt.LearningPathId, out var pid) && topicIdMap.TryGetValue(lpt.TopicId, out var tid))
            {
                lpt.Id = 0;
                lpt.LearningPathId = pid;
                lpt.TopicId = tid;
                lpt.LearningPath = null;
                lpt.Topic = null;
                _db.LearningPathTopics.Add(lpt);
            }
        }
        await _db.SaveChangesAsync();

        var projIdMap = new Dictionary<int, int>();
        foreach (var p in bundle.Projects)
        {
            var oldId = p.Id;
            p.Id = 0;
            p.UserId = 0;
            p.Tasks = new List<ProjectTask>();
            p.ProjectTopics = new List<ProjectTopic>();
            p.StudySessions = new List<StudySession>();
            _db.Projects.Add(p);
            await _db.SaveChangesAsync();
            projIdMap[oldId] = p.Id;
        }

        foreach (var pt in bundle.ProjectTasks)
        {
            if (projIdMap.TryGetValue(pt.ProjectId, out var pid))
            {
                pt.Id = 0;
                pt.ProjectId = pid;
                pt.ParentTaskId = null;
                pt.Project = null;
                pt.ParentTask = null;
                pt.Subtasks = new List<ProjectTask>();
                _db.ProjectTasks.Add(pt);
            }
        }

        foreach (var ptop in bundle.ProjectTopics)
        {
            if (projIdMap.TryGetValue(ptop.ProjectId, out var pid) && topicIdMap.TryGetValue(ptop.TopicId, out var tid))
            {
                ptop.ProjectId = pid;
                ptop.TopicId = tid;
                ptop.Project = null;
                ptop.Topic = null;
                _db.ProjectTopics.Add(ptop);
            }
        }
        await _db.SaveChangesAsync();

        var sessionIdMap = new Dictionary<int, int>();
        foreach (var s in bundle.StudySessions)
        {
            var oldId = s.Id;
            s.Id = 0;
            s.UserId = 0;
            s.TechnologyId = s.TechnologyId.HasValue && techIdMap.TryGetValue(s.TechnologyId.Value, out var techId) ? techId : null;
            s.ProjectId = s.ProjectId.HasValue && projIdMap.TryGetValue(s.ProjectId.Value, out var projId) ? projId : null;
            s.Technology = null;
            s.Project = null;
            s.SessionTopics = new List<SessionTopic>();
            _db.StudySessions.Add(s);
            await _db.SaveChangesAsync();
            sessionIdMap[oldId] = s.Id;
        }

        foreach (var st in bundle.SessionTopics)
        {
            if (sessionIdMap.TryGetValue(st.StudySessionId, out var sid) && topicIdMap.TryGetValue(st.TopicId, out var tid))
            {
                st.StudySessionId = sid;
                st.TopicId = tid;
                st.StudySession = null;
                st.Topic = null;
                _db.SessionTopics.Add(st);
            }
        }
        await _db.SaveChangesAsync();

        var journalIdMap = new Dictionary<int, int>();
        foreach (var j in bundle.JournalEntries)
        {
            if (topicIdMap.TryGetValue(j.TopicId, out var tid))
            {
                var oldId = j.Id;
                j.Id = 0;
                j.UserId = 0;
                j.TopicId = tid;
                j.Topic = null;
                j.Versions = new List<JournalVersion>();
                _db.JournalEntries.Add(j);
                await _db.SaveChangesAsync();
                journalIdMap[oldId] = j.Id;
            }
        }

        foreach (var jv in bundle.JournalVersions)
        {
            if (journalIdMap.TryGetValue(jv.JournalEntryId, out var jid))
            {
                jv.Id = 0;
                jv.JournalEntryId = jid;
                jv.JournalEntry = null;
                _db.JournalVersions.Add(jv);
            }
        }

        var promptIdMap = new Dictionary<int, int>();
        foreach (var pp in bundle.PracticePrompts)
        {
            if (topicIdMap.TryGetValue(pp.TopicId, out var tid))
            {
                var oldId = pp.Id;
                pp.Id = 0;
                pp.UserId = 0;
                pp.TopicId = tid;
                pp.Topic = null;
                _db.PracticePrompts.Add(pp);
                await _db.SaveChangesAsync();
                promptIdMap[oldId] = pp.Id;
            }
        }

        foreach (var pr in bundle.PracticeRecords)
        {
            if (topicIdMap.TryGetValue(pr.TopicId, out var tid))
            {
                pr.Id = 0;
                pr.UserId = 0;
                pr.TopicId = tid;
                pr.PracticePromptId = pr.PracticePromptId.HasValue && promptIdMap.TryGetValue(pr.PracticePromptId.Value, out var ppid) ? ppid : null;
                pr.Topic = null;
                pr.PracticePrompt = null;
                _db.PracticeRecords.Add(pr);
            }
        }

        foreach (var rs in bundle.RevisionSchedules)
        {
            if (topicIdMap.TryGetValue(rs.TopicId, out var tid))
            {
                rs.Id = 0;
                rs.UserId = 0;
                rs.TopicId = tid;
                rs.Topic = null;
                _db.RevisionSchedules.Add(rs);
            }
        }

        foreach (var rr in bundle.RevisionRecords)
        {
            if (topicIdMap.TryGetValue(rr.TopicId, out var tid))
            {
                rr.Id = 0;
                rr.UserId = 0;
                rr.TopicId = tid;
                rr.Topic = null;
                _db.RevisionRecords.Add(rr);
            }
        }

        var resIdMap = new Dictionary<int, int>();
        foreach (var r in bundle.Resources)
        {
            var oldId = r.Id;
            r.Id = 0;
            r.UserId = 0;
            r.ResourceTopics = new List<ResourceTopic>();
            _db.Resources.Add(r);
            await _db.SaveChangesAsync();
            resIdMap[oldId] = r.Id;
        }

        foreach (var rt in bundle.ResourceTopics)
        {
            if (resIdMap.TryGetValue(rt.ResourceId, out var rid) && topicIdMap.TryGetValue(rt.TopicId, out var tid))
            {
                _db.ResourceTopics.Add(new ResourceTopic { ResourceId = rid, TopicId = tid });
            }
        }

        var snipIdMap = new Dictionary<int, int>();
        foreach (var cs in bundle.CodeSnippets)
        {
            var oldId = cs.Id;
            cs.Id = 0;
            cs.UserId = 0;
            cs.SnippetTopics = new List<SnippetTopic>();
            _db.CodeSnippets.Add(cs);
            await _db.SaveChangesAsync();
            snipIdMap[oldId] = cs.Id;
        }

        foreach (var st in bundle.SnippetTopics)
        {
            if (snipIdMap.TryGetValue(st.CodeSnippetId, out var sid) && topicIdMap.TryGetValue(st.TopicId, out var tid))
            {
                _db.SnippetTopics.Add(new SnippetTopic { CodeSnippetId = sid, TopicId = tid });
            }
        }

        foreach (var d in bundle.DoubtRecords)
        {
            d.Id = 0;
            d.UserId = 0;
            d.TopicId = d.TopicId.HasValue && topicIdMap.TryGetValue(d.TopicId.Value, out var tid) ? tid : null;
            d.Topic = null;
            _db.DoubtRecords.Add(d);
        }

        foreach (var g in bundle.LearningGoals)
        {
            g.Id = 0;
            g.UserId = 0;
            _db.LearningGoals.Add(g);
        }

        foreach (var m in bundle.Milestones)
        {
            m.Id = 0;
            m.UserId = 0;
            _db.Milestones.Add(m);
        }

        foreach (var cl in bundle.LearningChangelogs)
        {
            cl.Id = 0;
            cl.UserId = 0;
            cl.TopicId = cl.TopicId.HasValue && topicIdMap.TryGetValue(cl.TopicId.Value, out var tid) ? tid : null;
            cl.ProjectId = cl.ProjectId.HasValue && projIdMap.TryGetValue(cl.ProjectId.Value, out var pid) ? pid : null;
            cl.Topic = null;
            cl.Project = null;
            _db.LearningChangelogs.Add(cl);
        }

        await _db.SaveChangesAsync();
    }

    private async Task WipeAllDomainTablesAsync()
    {
        _db.LearningChangelogs.RemoveRange(_db.LearningChangelogs);
        _db.DoubtRecords.RemoveRange(_db.DoubtRecords);
        _db.SnippetTopics.RemoveRange(_db.SnippetTopics);
        _db.CodeSnippets.RemoveRange(_db.CodeSnippets);
        _db.ResourceTopics.RemoveRange(_db.ResourceTopics);
        _db.Resources.RemoveRange(_db.Resources);
        _db.ProjectTopics.RemoveRange(_db.ProjectTopics);
        _db.ProjectTasks.RemoveRange(_db.ProjectTasks);
        _db.SessionTopics.RemoveRange(_db.SessionTopics);
        _db.StudySessions.RemoveRange(_db.StudySessions);
        _db.Projects.RemoveRange(_db.Projects);
        _db.RevisionRecords.RemoveRange(_db.RevisionRecords);
        _db.RevisionSchedules.RemoveRange(_db.RevisionSchedules);
        _db.PracticeRecords.RemoveRange(_db.PracticeRecords);
        _db.PracticePrompts.RemoveRange(_db.PracticePrompts);
        _db.JournalVersions.RemoveRange(_db.JournalVersions);
        _db.JournalEntries.RemoveRange(_db.JournalEntries);
        _db.LearningPathTopics.RemoveRange(_db.LearningPathTopics);
        _db.LearningPaths.RemoveRange(_db.LearningPaths);
        _db.TopicRelationships.RemoveRange(_db.TopicRelationships);
        await _db.SaveChangesAsync();

        // Clear self-referencing ParentTopicId before removing Topics
        var allTopics = await _db.Topics.ToListAsync();
        foreach (var t in allTopics) t.ParentTopicId = null;
        await _db.SaveChangesAsync();

        _db.Topics.RemoveRange(allTopics);
        await _db.SaveChangesAsync();

        _db.SubjectModules.RemoveRange(_db.SubjectModules);
        _db.Technologies.RemoveRange(_db.Technologies);
        _db.Sectors.RemoveRange(_db.Sectors);
        _db.LearningGoals.RemoveRange(_db.LearningGoals);
        _db.Milestones.RemoveRange(_db.Milestones);
        await _db.SaveChangesAsync();
    }

    private static void ClearTopicNavigations(Topic t)
    {
        t.Sector = null;
        t.Technology = null;
        t.SubjectModule = null;
        t.ParentTopic = null;
        t.ChildTopics = new List<Topic>();
        t.RevisionSchedule = null;
        t.OutgoingRelationships = new List<TopicRelationship>();
        t.IncomingRelationships = new List<TopicRelationship>();
        t.LearningPathTopics = new List<LearningPathTopic>();
        t.SessionTopics = new List<SessionTopic>();
        t.JournalEntries = new List<JournalEntry>();
        t.PracticePrompts = new List<PracticePrompt>();
        t.PracticeRecords = new List<PracticeRecord>();
        t.RevisionRecords = new List<RevisionRecord>();
        t.ProjectTopics = new List<ProjectTopic>();
        t.ResourceTopics = new List<ResourceTopic>();
        t.SnippetTopics = new List<SnippetTopic>();
        t.DoubtRecords = new List<DoubtRecord>();
    }
}

public class CarbonBackupBundle
{
    public DateTime ExportedAtUtc { get; set; }
    public string SchemaVersion { get; set; } = "1.0";
    public UserSettings? Settings { get; set; }
    public List<Sector> Sectors { get; set; } = new();
    public List<Technology> Technologies { get; set; } = new();
    public List<SubjectModule> SubjectModules { get; set; } = new();
    public List<Topic> Topics { get; set; } = new();
    public List<TopicRelationship> TopicRelationships { get; set; } = new();
    public List<LearningPath> LearningPaths { get; set; } = new();
    public List<LearningPathTopic> LearningPathTopics { get; set; } = new();
    public List<StudySession> StudySessions { get; set; } = new();
    public List<SessionTopic> SessionTopics { get; set; } = new();
    public List<JournalEntry> JournalEntries { get; set; } = new();
    public List<JournalVersion> JournalVersions { get; set; } = new();
    public List<PracticePrompt> PracticePrompts { get; set; } = new();
    public List<PracticeRecord> PracticeRecords { get; set; } = new();
    public List<RevisionSchedule> RevisionSchedules { get; set; } = new();
    public List<RevisionRecord> RevisionRecords { get; set; } = new();
    public List<Project> Projects { get; set; } = new();
    public List<ProjectTask> ProjectTasks { get; set; } = new();
    public List<ProjectTopic> ProjectTopics { get; set; } = new();
    public List<Resource> Resources { get; set; } = new();
    public List<ResourceTopic> ResourceTopics { get; set; } = new();
    public List<CodeSnippet> CodeSnippets { get; set; } = new();
    public List<SnippetTopic> SnippetTopics { get; set; } = new();
    public List<DoubtRecord> DoubtRecords { get; set; } = new();
    public List<LearningGoal> LearningGoals { get; set; } = new();
    public List<Milestone> Milestones { get; set; } = new();
    public List<LearningChangelog> LearningChangelogs { get; set; } = new();
}
