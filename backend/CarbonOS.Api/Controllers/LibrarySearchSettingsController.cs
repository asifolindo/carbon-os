using System.Text.Json;
using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using CarbonOS.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Controllers;

[Authorize]
[ApiController]
[Route("api")]
public class LibrarySearchSettingsController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly DataManagementService _dataService;
    private readonly ChangelogService _changelog;

    public LibrarySearchSettingsController(
        CarbonDbContext db,
        DataManagementService dataService,
        ChangelogService changelog)
    {
        _db = db;
        _dataService = dataService;
        _changelog = changelog;
    }

    // ==================== RESOURCES ====================

    [HttpGet("resources")]
    public async Task<ActionResult<List<ResourceDto>>> GetResources(
        [FromQuery] ResourceCategory? resourceType = null,
        [FromQuery] int? topicId = null,
        [FromQuery] string? search = null)
    {
        var query = _db.Resources
            .AsNoTracking()
            .Include(r => r.ResourceTopics)
                .ThenInclude(rt => rt.Topic)
                    .ThenInclude(t => t!.Technology)
            .AsQueryable();

        if (resourceType.HasValue)
            query = query.Where(r => r.ResourceType == resourceType.Value);
        if (topicId.HasValue)
            query = query.Where(r => r.ResourceTopics.Any(rt => rt.TopicId == topicId.Value));

        var list = await query.OrderByDescending(r => r.CreatedAtUtc).ToListAsync();
        var mapped = list.Select(MapResource).ToList();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            mapped = mapped.Where(r =>
                r.Title.ToLowerInvariant().Contains(term)
                || r.Description.ToLowerInvariant().Contains(term)
                || r.UrlOrReference.ToLowerInvariant().Contains(term)
                || r.Tags.Any(t => t.ToLowerInvariant().Contains(term))
                || r.Topics.Any(t => t.TopicName.ToLowerInvariant().Contains(term)))
                .ToList();
        }

        return Ok(mapped);
    }

    [HttpPost("resources")]
    public async Task<ActionResult<ResourceDto>> CreateResource([FromBody] UpsertResourceRequest request)
    {
        var res = new Resource
        {
            Title = request.Title.Trim(),
            UrlOrReference = request.UrlOrReference.Trim(),
            Description = request.Description.Trim(),
            ResourceType = request.ResourceType,
            TagsCsv = string.Join(",", request.Tags.Select(t => t.Trim()).Where(t => t.Length > 0)),
            IsBookmarked = request.IsBookmarked,
            IsDemo = false
        };
        _db.Resources.Add(res);
        await _db.SaveChangesAsync();

        await SyncResourceTopicsAsync(res.Id, request.TopicIds);

        var loaded = await _db.Resources
            .AsNoTracking()
            .Include(r => r.ResourceTopics).ThenInclude(rt => rt.Topic)!.ThenInclude(t => t.Technology)
            .FirstAsync(r => r.Id == res.Id);

        return Created($"api/resources/{res.Id}", MapResource(loaded));
    }

    [HttpPut("resources/{id:int}")]
    public async Task<ActionResult<ResourceDto>> UpdateResource(int id, [FromBody] UpsertResourceRequest request)
    {
        var res = await _db.Resources.FindAsync(id)
            ?? throw new KeyNotFoundException($"Resource {id} was not found.");

        res.Title = request.Title.Trim();
        res.UrlOrReference = request.UrlOrReference.Trim();
        res.Description = request.Description.Trim();
        res.ResourceType = request.ResourceType;
        res.TagsCsv = string.Join(",", request.Tags.Select(t => t.Trim()).Where(t => t.Length > 0));
        res.IsBookmarked = request.IsBookmarked;
        res.IsDemo = false;
        await _db.SaveChangesAsync();

        await SyncResourceTopicsAsync(id, request.TopicIds);

        var loaded = await _db.Resources
            .AsNoTracking()
            .Include(r => r.ResourceTopics).ThenInclude(rt => rt.Topic)!.ThenInclude(t => t.Technology)
            .FirstAsync(r => r.Id == id);

        return Ok(MapResource(loaded));
    }

    [HttpDelete("resources/{id:int}")]
    public async Task<IActionResult> DeleteResource(int id)
    {
        var res = await _db.Resources.FindAsync(id)
            ?? throw new KeyNotFoundException($"Resource {id} was not found.");
        _db.Resources.Remove(res);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ==================== CODE SNIPPETS ====================

    [HttpGet("snippets")]
    public async Task<ActionResult<List<CodeSnippetDto>>> GetSnippets(
        [FromQuery] string? language = null,
        [FromQuery] int? topicId = null,
        [FromQuery] string? search = null)
    {
        var query = _db.CodeSnippets
            .AsNoTracking()
            .Include(s => s.SnippetTopics)
                .ThenInclude(st => st.Topic)
                    .ThenInclude(t => t!.Technology)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(language))
            query = query.Where(s => s.Language.ToLower() == language.Trim().ToLower());
        if (topicId.HasValue)
            query = query.Where(s => s.SnippetTopics.Any(st => st.TopicId == topicId.Value));

        var list = await query.OrderByDescending(s => s.UpdatedAtUtc).ToListAsync();
        var mapped = list.Select(MapSnippet).ToList();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            mapped = mapped.Where(s =>
                s.Title.ToLowerInvariant().Contains(term)
                || s.Description.ToLowerInvariant().Contains(term)
                || s.Code.ToLowerInvariant().Contains(term)
                || s.Tags.Any(t => t.ToLowerInvariant().Contains(term)))
                .ToList();
        }

        return Ok(mapped);
    }

    [HttpPost("snippets")]
    public async Task<ActionResult<CodeSnippetDto>> CreateSnippet([FromBody] UpsertCodeSnippetRequest request)
    {
        var now = DateTime.UtcNow;
        var snip = new CodeSnippet
        {
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            Language = request.Language.Trim().ToLowerInvariant(),
            Code = request.Code,
            TagsCsv = string.Join(",", request.Tags.Select(t => t.Trim()).Where(t => t.Length > 0)),
            IsDemo = false,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };
        _db.CodeSnippets.Add(snip);
        await _db.SaveChangesAsync();

        await SyncSnippetTopicsAsync(snip.Id, request.TopicIds);

        var loaded = await _db.CodeSnippets
            .AsNoTracking()
            .Include(s => s.SnippetTopics).ThenInclude(st => st.Topic)!.ThenInclude(t => t.Technology)
            .FirstAsync(s => s.Id == snip.Id);

        return Created($"api/snippets/{snip.Id}", MapSnippet(loaded));
    }

    [HttpPut("snippets/{id:int}")]
    public async Task<ActionResult<CodeSnippetDto>> UpdateSnippet(int id, [FromBody] UpsertCodeSnippetRequest request)
    {
        var snip = await _db.CodeSnippets.FindAsync(id)
            ?? throw new KeyNotFoundException($"Code snippet {id} was not found.");

        snip.Title = request.Title.Trim();
        snip.Description = request.Description.Trim();
        snip.Language = request.Language.Trim().ToLowerInvariant();
        snip.Code = request.Code;
        snip.TagsCsv = string.Join(",", request.Tags.Select(t => t.Trim()).Where(t => t.Length > 0));
        snip.IsDemo = false;
        snip.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        await SyncSnippetTopicsAsync(id, request.TopicIds);

        var loaded = await _db.CodeSnippets
            .AsNoTracking()
            .Include(s => s.SnippetTopics).ThenInclude(st => st.Topic)!.ThenInclude(t => t.Technology)
            .FirstAsync(s => s.Id == id);

        return Ok(MapSnippet(loaded));
    }

    [HttpDelete("snippets/{id:int}")]
    public async Task<IActionResult> DeleteSnippet(int id)
    {
        var snip = await _db.CodeSnippets.FindAsync(id)
            ?? throw new KeyNotFoundException($"Code snippet {id} was not found.");
        _db.CodeSnippets.Remove(snip);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ==================== DOUBT TRACKER ====================

    [HttpGet("doubts")]
    public async Task<ActionResult<List<DoubtRecordDto>>> GetDoubts(
        [FromQuery] DoubtStatus? status = null,
        [FromQuery] int? topicId = null)
    {
        var query = _db.DoubtRecords
            .AsNoTracking()
            .Include(d => d.Topic)!.ThenInclude(t => t.Technology)
            .AsQueryable();

        if (status.HasValue)
            query = query.Where(d => d.Status == status.Value);
        if (topicId.HasValue)
            query = query.Where(d => d.TopicId == topicId.Value);

        var list = await query.OrderByDescending(d => d.UpdatedAtUtc).ToListAsync();
        return Ok(list.Select(MapDoubt).ToList());
    }

    [HttpPost("doubts")]
    public async Task<ActionResult<DoubtRecordDto>> CreateDoubt([FromBody] UpsertDoubtRequest request)
    {
        var now = DateTime.UtcNow;
        var doubt = new DoubtRecord
        {
            TopicId = request.TopicId,
            Question = request.Question.Trim(),
            Description = request.Description.Trim(),
            Attempts = request.Attempts.Trim(),
            PossibleSolutions = request.PossibleSolutions.Trim(),
            FinalExplanation = request.FinalExplanation.Trim(),
            RelatedResourceIdsJson = JsonSerializer.Serialize(request.RelatedResourceIds.Distinct().ToList()),
            Status = request.Status,
            IsDemo = false,
            CreatedAtUtc = now,
            ResolvedAtUtc = request.Status == DoubtStatus.Resolved ? now : null,
            UpdatedAtUtc = now
        };
        _db.DoubtRecords.Add(doubt);
        await _db.SaveChangesAsync();

        var loaded = await _db.DoubtRecords
            .AsNoTracking()
            .Include(d => d.Topic)!.ThenInclude(t => t.Technology)
            .FirstAsync(d => d.Id == doubt.Id);

        return Created($"api/doubts/{doubt.Id}", MapDoubt(loaded));
    }

    [HttpPut("doubts/{id:int}")]
    public async Task<ActionResult<DoubtRecordDto>> UpdateDoubt(int id, [FromBody] UpsertDoubtRequest request)
    {
        var doubt = await _db.DoubtRecords.FindAsync(id)
            ?? throw new KeyNotFoundException($"Doubt record {id} was not found.");

        var prevStatus = doubt.Status;
        var now = DateTime.UtcNow;
        doubt.TopicId = request.TopicId;
        doubt.Question = request.Question.Trim();
        doubt.Description = request.Description.Trim();
        doubt.Attempts = request.Attempts.Trim();
        doubt.PossibleSolutions = request.PossibleSolutions.Trim();
        doubt.FinalExplanation = request.FinalExplanation.Trim();
        doubt.RelatedResourceIdsJson = JsonSerializer.Serialize(request.RelatedResourceIds.Distinct().ToList());
        doubt.Status = request.Status;
        doubt.ResolvedAtUtc = request.Status == DoubtStatus.Resolved ? (doubt.ResolvedAtUtc ?? now) : null;
        doubt.IsDemo = false;
        doubt.UpdatedAtUtc = now;
        await _db.SaveChangesAsync();

        if (prevStatus != DoubtStatus.Resolved && request.Status == DoubtStatus.Resolved)
        {
            await _changelog.LogAsync("DoubtResolved", $"Resolved Doubt: {doubt.Question}", doubt.FinalExplanation, topicId: doubt.TopicId);
        }

        var loaded = await _db.DoubtRecords
            .AsNoTracking()
            .Include(d => d.Topic)!.ThenInclude(t => t.Technology)
            .FirstAsync(d => d.Id == id);

        return Ok(MapDoubt(loaded));
    }

    [HttpDelete("doubts/{id:int}")]
    public async Task<IActionResult> DeleteDoubt(int id)
    {
        var doubt = await _db.DoubtRecords.FindAsync(id)
            ?? throw new KeyNotFoundException($"Doubt record {id} was not found.");
        _db.DoubtRecords.Remove(doubt);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ==================== LEARNING CHANGELOG ====================

    [HttpGet("changelog")]
    public async Task<ActionResult<List<LearningChangelogDto>>> GetChangelog(
        [FromQuery] string? eventType = null,
        [FromQuery] int limit = 60)
    {
        var query = _db.LearningChangelogs
            .AsNoTracking()
            .Include(c => c.Topic)
            .Include(c => c.Project)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(eventType))
            query = query.Where(c => c.EventType == eventType);

        var items = await query
            .OrderByDescending(c => c.OccurredAtUtc)
            .Take(Math.Clamp(limit, 1, 200))
            .ToListAsync();

        return Ok(items.Select(c => new LearningChangelogDto(
            c.Id, c.EventType, c.Title, c.Summary,
            c.TopicId, c.Topic?.Name, c.ProjectId, c.Project?.Name,
            c.IsDemo, c.OccurredAtUtc
        )).ToList());
    }

    // ==================== GLOBAL SEARCH ====================

    [HttpGet("search")]
    public async Task<ActionResult<List<GlobalSearchHitDto>>> GlobalSearch([FromQuery] string q)
    {
        if (string.IsNullOrWhiteSpace(q))
        {
            return Ok(new List<GlobalSearchHitDto>());
        }

        var term = q.Trim().ToLowerInvariant();
        var hits = new List<GlobalSearchHitDto>();

        var topics = await _db.Topics
            .AsNoTracking()
            .Where(t => !t.IsArchived && (t.Name.ToLower().Contains(term) || t.Description.ToLower().Contains(term)))
            .Include(t => t.Technology)
            .Take(8)
            .ToListAsync();
        hits.AddRange(topics.Select(t => new GlobalSearchHitDto("Topic", t.Id, t.Name, t.Technology?.Name ?? "Topic", $"/topics?topicId={t.Id}", t.Status.ToString())));

        var techs = await _db.Technologies
            .AsNoTracking()
            .Where(t => t.Name.ToLower().Contains(term) || t.Description.ToLower().Contains(term))
            .Include(t => t.Sector)
            .Take(5)
            .ToListAsync();
        hits.AddRange(techs.Select(t => new GlobalSearchHitDto("Technology", t.Id, t.Name, t.Sector?.Name ?? "Sector", $"/roadmap?techId={t.Id}", t.Category)));

        var journals = await _db.JournalEntries
            .AsNoTracking()
            .Where(j => j.Title.ToLower().Contains(term) || j.PersonalExplanation.ToLower().Contains(term) || j.KeyTakeaways.ToLower().Contains(term))
            .Include(j => j.Topic)
            .Take(6)
            .ToListAsync();
        hits.AddRange(journals.Select(j => new GlobalSearchHitDto("Journal", j.Id, j.Title, j.Topic?.Name ?? "Journal", $"/journal?entryId={j.Id}", $"v{j.CurrentVersionNumber}")));

        var projects = await _db.Projects
            .AsNoTracking()
            .Where(p => p.Name.ToLower().Contains(term) || p.Description.ToLower().Contains(term) || p.TechnologyStack.ToLower().Contains(term))
            .Take(5)
            .ToListAsync();
        hits.AddRange(projects.Select(p => new GlobalSearchHitDto("Project", p.Id, p.Name, p.TechnologyStack, $"/projects?projectId={p.Id}", p.Status.ToString())));

        var resources = await _db.Resources
            .AsNoTracking()
            .Where(r => r.Title.ToLower().Contains(term) || r.Description.ToLower().Contains(term) || r.TagsCsv.ToLower().Contains(term))
            .Take(5)
            .ToListAsync();
        hits.AddRange(resources.Select(r => new GlobalSearchHitDto("Resource", r.Id, r.Title, r.UrlOrReference, "/library?tab=resources", r.ResourceType.ToString())));

        var snippets = await _db.CodeSnippets
            .AsNoTracking()
            .Where(s => s.Title.ToLower().Contains(term) || s.Code.ToLower().Contains(term) || s.TagsCsv.ToLower().Contains(term))
            .Take(5)
            .ToListAsync();
        hits.AddRange(snippets.Select(s => new GlobalSearchHitDto("Snippet", s.Id, s.Title, s.Description, "/library?tab=snippets", s.Language)));

        var doubts = await _db.DoubtRecords
            .AsNoTracking()
            .Where(d => d.Question.ToLower().Contains(term) || d.Description.ToLower().Contains(term))
            .Take(5)
            .ToListAsync();
        hits.AddRange(doubts.Select(d => new GlobalSearchHitDto("Doubt", d.Id, d.Question, d.Status.ToString(), "/library?tab=doubts", d.Status.ToString())));

        return Ok(hits);
    }

    // ==================== NOTIFICATIONS & IN-APP REMINDERS ====================

    [HttpGet("notifications")]
    public async Task<ActionResult<List<NotificationReminderDto>>> GetNotifications()
    {
        var settings = await _db.UserSettings.AsNoTracking().FirstOrDefaultAsync();
        if (settings != null && !settings.EnableReminders)
        {
            return Ok(new List<NotificationReminderDto>());
        }

        var now = DateTime.UtcNow;
        var today = now.Date;
        var list = new List<NotificationReminderDto>();

        var dueRevs = await _db.RevisionSchedules
            .AsNoTracking()
            .Where(r => !r.IsPaused && !r.Topic!.IsArchived && r.NextRevisionDueUtc < today.AddDays(1))
            .Include(r => r.Topic)
            .OrderBy(r => r.NextRevisionDueUtc)
            .Take(6)
            .ToListAsync();

        foreach (var r in dueRevs)
        {
            var isOverdue = r.NextRevisionDueUtc < today;
            list.Add(new NotificationReminderDto(
                $"rev-{r.Id}",
                "Revision",
                isOverdue ? "high" : "medium",
                isOverdue ? $"Overdue Revision: {r.Topic!.Name}" : $"Revision Due Today: {r.Topic!.Name}",
                $"Scheduled interval: {r.CurrentIntervalDays}d. Recall check keeps memory strong.",
                "/revisions",
                r.NextRevisionDueUtc
            ));
        }

        var urgentTasks = await _db.ProjectTasks
            .AsNoTracking()
            .Where(t => t.KanbanStatus != KanbanTaskStatus.Done && t.DeadlineUtc != null && t.DeadlineUtc <= today.AddDays(3))
            .Include(t => t.Project)
            .OrderBy(t => t.DeadlineUtc)
            .Take(4)
            .ToListAsync();

        foreach (var t in urgentTasks)
        {
            list.Add(new NotificationReminderDto(
                $"task-{t.Id}",
                "Task",
                t.DeadlineUtc < now ? "high" : "medium",
                $"Upcoming Task Deadline: {t.Title}",
                $"Project: {t.Project?.Name}",
                $"/projects?projectId={t.ProjectId}",
                t.DeadlineUtc
            ));
        }

        var todayMins = await _db.StudySessions
            .Where(s => s.StartTimeUtc >= today)
            .SumAsync(s => (int?)s.DurationMinutes) ?? 0;

        var dailyTarget = settings?.DailyStudyTargetMinutes ?? 120;
        if (todayMins < dailyTarget)
        {
            list.Add(new NotificationReminderDto(
                "goal-daily",
                "Goal",
                "info",
                $"Daily Study Goal: {todayMins}/{dailyTarget}m completed",
                $"{dailyTarget - todayMins} minutes remaining to hit today's study target.",
                "/timer",
                today.AddDays(1)
            ));
        }

        return Ok(list);
    }

    // ==================== SETTINGS & DATA MANAGEMENT ====================

    [HttpGet("settings")]
    public async Task<ActionResult<UserSettingsDto>> GetSettings()
    {
        var s = await _db.UserSettings.FirstOrDefaultAsync() ?? new UserSettings();
        var hasDemo = await _dataService.HasDemoDataAsync();
        return Ok(MapSettings(s, hasDemo));
    }

    [HttpPut("settings")]
    public async Task<ActionResult<UserSettingsDto>> UpdateSettings([FromBody] UpdateUserSettingsRequest request)
    {
        var s = await _db.UserSettings.FirstOrDefaultAsync();
        if (s == null)
        {
            s = new UserSettings();
            _db.UserSettings.Add(s);
        }

        s.ThemeMode = request.ThemeMode == "light" ? "light" : "dark";
        s.AccentColor = string.IsNullOrWhiteSpace(request.AccentColor) ? "#5df0a8" : request.AccentColor;
        s.ReducedMotion = request.ReducedMotion;
        s.CompactMode = request.CompactMode;
        s.DailyStudyTargetMinutes = Math.Clamp(request.DailyStudyTargetMinutes, 5, 960);
        s.WeeklyStudyTargetMinutes = Math.Clamp(request.WeeklyStudyTargetMinutes, 15, 5000);
        s.DefaultCountdownMinutes = Math.Clamp(request.DefaultCountdownMinutes, 5, 360);
        s.PomodoroWorkMinutes = Math.Clamp(request.PomodoroWorkMinutes, 5, 180);
        s.ShortBreakMinutes = Math.Clamp(request.ShortBreakMinutes, 1, 60);
        s.LongBreakMinutes = Math.Clamp(request.LongBreakMinutes, 1, 120);
        s.PomodoroCyclesBeforeLongBreak = Math.Clamp(request.PomodoroCyclesBeforeLongBreak, 1, 12);

        var cleanedIntervals = request.RevisionIntervalsDays
            .Where(d => d >= 1 && d <= 365)
            .Distinct()
            .OrderBy(d => d)
            .ToList();
        s.RevisionIntervalsCsv = cleanedIntervals.Count > 0 ? string.Join(",", cleanedIntervals) : "1,3,7,14,30";

        s.WeekStartDay = request.WeekStartDay;
        s.DateTimeFormat = request.DateTimeFormat;
        s.EnableReminders = request.EnableReminders;
        s.EnableAutosave = request.EnableAutosave;
        s.EnableBrowserNotifications = request.EnableBrowserNotifications;
        if (!string.IsNullOrWhiteSpace(request.DashboardWidgetsJson))
        {
            s.DashboardWidgetsJson = request.DashboardWidgetsJson;
        }
        if (request.ClearGitHubToken)
        {
            s.GitHubPersonalAccessToken = null;
        }
        else if (!string.IsNullOrWhiteSpace(request.GitHubPersonalAccessToken))
        {
            s.GitHubPersonalAccessToken = request.GitHubPersonalAccessToken.Trim();
        }
        s.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        var hasDemo = await _dataService.HasDemoDataAsync();
        return Ok(MapSettings(s, hasDemo));
    }

    [HttpGet("data/export")]
    public async Task<ActionResult<CarbonBackupBundle>> ExportBackup()
        => Ok(await _dataService.ExportBackupAsync());

    [HttpPost("data/import")]
    public async Task<IActionResult> ImportBackup([FromBody] CarbonBackupBundle bundle)
    {
        await _dataService.ImportBackupAsync(bundle);
        return Ok(new { message = "Backup restored successfully." });
    }

    [HttpPost("data/clear-demo")]
    public async Task<IActionResult> ClearDemoData()
    {
        var removed = await _dataService.ClearDemoActivityAsync();
        return Ok(new { removedRecords = removed, message = $"Removed {removed} demonstration activity records while keeping your knowledge curriculum intact." });
    }

    [HttpPost("data/reset")]
    public async Task<IActionResult> ResetAllData([FromQuery] string confirm = "")
    {
        if (!string.Equals(confirm, "RESET", StringComparison.Ordinal))
        {
            return BadRequest(new { title = "Confirmation required", detail = "Pass confirm=RESET to reset the database to its initial starter state." });
        }

        await _dataService.ResetToStarterSeedAsync();
        return Ok(new { message = "Database reset to initial starter curriculum and demonstration state." });
    }

    private async Task SyncResourceTopicsAsync(int resourceId, List<int> topicIds)
    {
        var existing = await _db.ResourceTopics.Where(rt => rt.ResourceId == resourceId).ToListAsync();
        _db.ResourceTopics.RemoveRange(existing);
        var validIds = (await _db.Topics.Select(t => t.Id).ToListAsync()).ToHashSet();
        foreach (var tid in topicIds.Distinct().Where(validIds.Contains))
        {
            _db.ResourceTopics.Add(new ResourceTopic { ResourceId = resourceId, TopicId = tid });
        }
        await _db.SaveChangesAsync();
    }

    private async Task SyncSnippetTopicsAsync(int snippetId, List<int> topicIds)
    {
        var existing = await _db.SnippetTopics.Where(st => st.CodeSnippetId == snippetId).ToListAsync();
        _db.SnippetTopics.RemoveRange(existing);
        var validIds = (await _db.Topics.Select(t => t.Id).ToListAsync()).ToHashSet();
        foreach (var tid in topicIds.Distinct().Where(validIds.Contains))
        {
            _db.SnippetTopics.Add(new SnippetTopic { CodeSnippetId = snippetId, TopicId = tid });
        }
        await _db.SaveChangesAsync();
    }

    private static UserSettingsDto MapSettings(UserSettings s, bool hasDemo) => new(
        s.ThemeMode,
        s.AccentColor,
        s.ReducedMotion,
        s.CompactMode,
        s.DailyStudyTargetMinutes,
        s.WeeklyStudyTargetMinutes,
        s.DefaultCountdownMinutes,
        s.PomodoroWorkMinutes,
        s.ShortBreakMinutes,
        s.LongBreakMinutes,
        s.PomodoroCyclesBeforeLongBreak,
        SpacedRepetitionService.ParseIntervals(s.RevisionIntervalsCsv),
        s.WeekStartDay,
        s.DateTimeFormat,
        s.EnableReminders,
        s.EnableAutosave,
        s.EnableBrowserNotifications,
        s.DashboardWidgetsJson,
        hasDemo,
        !string.IsNullOrWhiteSpace(s.GitHubPersonalAccessToken),
        s.UpdatedAtUtc
    );

    public static ResourceDto MapResource(Resource r) => new(
        r.Id,
        r.Title,
        r.UrlOrReference,
        r.Description,
        r.ResourceType,
        string.IsNullOrWhiteSpace(r.TagsCsv) ? new List<string>() : r.TagsCsv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList(),
        r.IsBookmarked,
        r.IsDemo,
        r.CreatedAtUtc,
        r.ResourceTopics.Select(rt => new TopicRefDto(
            rt.TopicId,
            rt.Topic?.Name ?? $"Topic #{rt.TopicId}",
            rt.Topic?.Technology?.Name ?? "General"
        )).ToList()
    );

    public static CodeSnippetDto MapSnippet(CodeSnippet s) => new(
        s.Id,
        s.Title,
        s.Description,
        s.Language,
        s.Code,
        string.IsNullOrWhiteSpace(s.TagsCsv) ? new List<string>() : s.TagsCsv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList(),
        s.IsDemo,
        s.CreatedAtUtc,
        s.UpdatedAtUtc,
        s.SnippetTopics.Select(st => new TopicRefDto(
            st.TopicId,
            st.Topic?.Name ?? $"Topic #{st.TopicId}",
            st.Topic?.Technology?.Name ?? "General"
        )).ToList()
    );

    public static DoubtRecordDto MapDoubt(DoubtRecord d)
    {
        List<int> resIds;
        try { resIds = JsonSerializer.Deserialize<List<int>>(d.RelatedResourceIdsJson) ?? new List<int>(); }
        catch { resIds = new List<int>(); }

        return new DoubtRecordDto(
            d.Id,
            d.TopicId,
            d.Topic?.Name,
            d.Topic?.Technology?.Name,
            d.Question,
            d.Description,
            d.Attempts,
            d.PossibleSolutions,
            d.FinalExplanation,
            resIds,
            d.Status,
            d.IsDemo,
            d.CreatedAtUtc,
            d.ResolvedAtUtc,
            d.UpdatedAtUtc
        );
    }
}
