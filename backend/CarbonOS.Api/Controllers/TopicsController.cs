using System.ComponentModel.DataAnnotations;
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
public class TopicsController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly TopicIntelligenceService _intelligence;
    private readonly ChangelogService _changelog;

    public TopicsController(
        CarbonDbContext db,
        TopicIntelligenceService intelligence,
        ChangelogService changelog)
    {
        _db = db;
        _intelligence = intelligence;
        _changelog = changelog;
    }

    [HttpGet("topics")]
    public async Task<ActionResult<List<TopicSummaryDto>>> GetTopics(
        [FromQuery] int? sectorId = null,
        [FromQuery] int? technologyId = null,
        [FromQuery] TopicStatus? status = null,
        [FromQuery] DifficultyLevel? difficulty = null,
        [FromQuery] string? search = null,
        [FromQuery] bool includeArchived = false)
    {
        var list = await _intelligence.GetTopicSummariesAsync(includeArchived);

        if (sectorId.HasValue)
            list = list.Where(t => t.SectorId == sectorId.Value).ToList();
        if (technologyId.HasValue)
            list = list.Where(t => t.TechnologyId == technologyId.Value).ToList();
        if (status.HasValue)
            list = list.Where(t => t.Status == status.Value).ToList();
        if (difficulty.HasValue)
            list = list.Where(t => t.Difficulty == difficulty.Value).ToList();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            list = list.Where(t =>
                t.Name.ToLowerInvariant().Contains(term)
                || t.Description.ToLowerInvariant().Contains(term)
                || t.TechnologyName.ToLowerInvariant().Contains(term)
                || t.SectorName.ToLowerInvariant().Contains(term)).ToList();
        }

        return Ok(list);
    }

    [HttpGet("topics/{id:int}")]
    public async Task<ActionResult<TopicDetailDto>> GetTopicDetail(int id)
    {
        var summary = await _intelligence.GetSingleTopicSummaryAsync(id)
            ?? throw new KeyNotFoundException($"Topic {id} was not found.");

        var now = DateTime.UtcNow;

        var outgoing = await _db.TopicRelationships
            .AsNoTracking()
            .Where(r => r.SourceTopicId == id)
            .Include(r => r.SourceTopic)!.ThenInclude(t => t.Sector)
            .Include(r => r.TargetTopic)!.ThenInclude(t => t.Sector)
            .Select(r => MapRelationship(r))
            .ToListAsync();

        var incoming = await _db.TopicRelationships
            .AsNoTracking()
            .Where(r => r.TargetTopicId == id)
            .Include(r => r.SourceTopic)!.ThenInclude(t => t.Sector)
            .Include(r => r.TargetTopic)!.ThenInclude(t => t.Sector)
            .Select(r => MapRelationship(r))
            .ToListAsync();

        var sessions = await _db.StudySessions
            .AsNoTracking()
            .Where(s => s.SessionTopics.Any(st => st.TopicId == id))
            .Include(s => s.Technology)
            .Include(s => s.Project)
            .Include(s => s.SessionTopics).ThenInclude(st => st.Topic)!.ThenInclude(t => t.Technology)
            .OrderByDescending(s => s.StartTimeUtc)
            .ToListAsync();

        var journals = await _db.JournalEntries
            .AsNoTracking()
            .Where(j => j.TopicId == id)
            .Include(j => j.Topic)!.ThenInclude(t => t.Technology)
            .Include(j => j.Topic)!.ThenInclude(t => t.Sector)
            .Include(j => j.Versions)
            .OrderByDescending(j => j.UpdatedAtUtc)
            .ToListAsync();

        var practices = await _db.PracticeRecords
            .AsNoTracking()
            .Where(p => p.TopicId == id)
            .Include(p => p.Topic)!.ThenInclude(t => t.Technology)
            .OrderByDescending(p => p.PracticedAtUtc)
            .ToListAsync();

        var prompts = await _db.PracticePrompts
            .AsNoTracking()
            .Where(p => p.TopicId == id)
            .Include(p => p.Topic)!.ThenInclude(t => t.Technology)
            .OrderBy(p => p.PracticeType)
            .ToListAsync();

        var topicEntity = await _db.Topics
            .AsNoTracking()
            .Include(t => t.Sector)
            .Include(t => t.Technology)
            .Include(t => t.JournalEntries)
            .Include(t => t.RevisionSchedule)
            .FirstAsync(t => t.Id == id);

        var revHistory = await _db.RevisionRecords
            .AsNoTracking()
            .Where(r => r.TopicId == id)
            .OrderByDescending(r => r.RevisedAtUtc)
            .ToListAsync();

        var projects = await _db.ProjectTopics
            .AsNoTracking()
            .Where(pt => pt.TopicId == id)
            .Include(pt => pt.Project)
            .Select(pt => new TopicProjectLinkDto(
                pt.ProjectId,
                pt.Project!.Name,
                pt.Project.Status,
                pt.ApplicationLevel,
                pt.SkillsDemonstrated,
                pt.ImplementationNotes
            ))
            .ToListAsync();

        var resources = await _db.Resources
            .AsNoTracking()
            .Where(r => r.ResourceTopics.Any(rt => rt.TopicId == id))
            .Include(r => r.ResourceTopics).ThenInclude(rt => rt.Topic)!.ThenInclude(t => t.Technology)
            .OrderByDescending(r => r.CreatedAtUtc)
            .ToListAsync();

        var snippets = await _db.CodeSnippets
            .AsNoTracking()
            .Where(s => s.SnippetTopics.Any(st => st.TopicId == id))
            .Include(s => s.SnippetTopics).ThenInclude(st => st.Topic)!.ThenInclude(t => t.Technology)
            .OrderByDescending(s => s.UpdatedAtUtc)
            .ToListAsync();

        var doubts = await _db.DoubtRecords
            .AsNoTracking()
            .Where(d => d.TopicId == id)
            .Include(d => d.Topic)!.ThenInclude(t => t.Technology)
            .OrderByDescending(d => d.UpdatedAtUtc)
            .ToListAsync();

        return Ok(new TopicDetailDto(
            summary,
            outgoing,
            incoming,
            sessions.Select(StudyTimerService.MapSession).ToList(),
            journals.Select(JournalController.MapJournalEntry).ToList(),
            practices.Select(PracticeRevisionsController.MapPracticeRecord).ToList(),
            prompts.Select(PracticeRevisionsController.MapPracticePrompt).ToList(),
            topicEntity.RevisionSchedule != null
                ? SpacedRepetitionService.MapSchedule(topicEntity.RevisionSchedule, topicEntity, now)
                : null,
            revHistory.Select(r => new RevisionRecordDto(
                r.Id, id, topicEntity.Name, topicEntity.Technology?.Name ?? "General",
                r.RevisedAtUtc, r.PromptTypeUsed, r.RecallNotes, r.ForgottenDetails,
                r.RecallQuality, r.PreviousIntervalDays, r.NewIntervalDays, r.NextScheduledAtUtc,
                r.DurationMinutes, r.IsDemo
            )).ToList(),
            projects,
            resources.Select(LibrarySearchSettingsController.MapResource).ToList(),
            snippets.Select(LibrarySearchSettingsController.MapSnippet).ToList(),
            doubts.Select(LibrarySearchSettingsController.MapDoubt).ToList()
        ));
    }

    [HttpPost("topics")]
    public async Task<ActionResult<TopicSummaryDto>> CreateTopic([FromBody] UpsertTopicRequest request)
    {
        var tech = await _db.Technologies.FindAsync(request.TechnologyId)
            ?? throw new KeyNotFoundException($"Technology {request.TechnologyId} was not found.");

        if (await _db.Topics.AnyAsync(t => t.TechnologyId == tech.Id && t.Name.ToLower() == request.Name.Trim().ToLower()))
        {
            throw new InvalidOperationException($"A topic named '{request.Name.Trim()}' already exists under {tech.Name}. Reuse the central topic record instead of duplicating it.");
        }

        if (request.Status == TopicStatus.Mastered && !request.ForceManualStatusOverride)
        {
            throw new ValidationException("A newly created topic has no learning evidence yet. Start with NotStarted/Learning, or explicitly enable manual status override.");
        }

        var baseSlug = ChangelogService.Slugify(request.Name);
        var slug = baseSlug;
        var idx = 2;
        while (await _db.Topics.AnyAsync(t => t.Slug == slug))
        {
            slug = $"{baseSlug}-{idx++}";
        }

        var now = DateTime.UtcNow;
        var topic = new Topic
        {
            Name = request.Name.Trim(),
            Slug = slug,
            Description = request.Description.Trim(),
            SectorId = tech.SectorId,
            TechnologyId = tech.Id,
            SubjectModuleId = request.SubjectModuleId,
            ParentTopicId = request.ParentTopicId,
            Difficulty = request.Difficulty,
            Priority = request.Priority,
            Status = request.Status,
            IsManualStatusOverride = request.ForceManualStatusOverride,
            ManualOverrideReason = request.ForceManualStatusOverride ? request.ManualOverrideReason : null,
            EstimatedMinutes = request.EstimatedMinutes,
            CreatedAtUtc = now,
            StartedAtUtc = request.Status != TopicStatus.NotStarted ? now : null,
            CompletedAtUtc = request.Status == TopicStatus.Mastered ? now : null,
            UpdatedAtUtc = now
        };

        _db.Topics.Add(topic);
        await _db.SaveChangesAsync();

        if (request.PrerequisiteTopicIds is { Count: > 0 })
        {
            foreach (var prereqId in request.PrerequisiteTopicIds.Distinct().Where(pid => pid != topic.Id))
            {
                if (await _db.Topics.AnyAsync(t => t.Id == prereqId))
                {
                    _db.TopicRelationships.Add(new TopicRelationship
                    {
                        SourceTopicId = prereqId,
                        TargetTopicId = topic.Id,
                        RelationshipType = TopicRelationshipType.Prerequisite,
                        Label = "prerequisite for",
                        Strength = 4
                    });
                }
            }
            await _db.SaveChangesAsync();
        }

        await _changelog.LogAsync("TopicStarted", $"Added Topic: {topic.Name}", $"Created under {tech.Name} ({topic.Status}).", topicId: topic.Id);

        var created = await _intelligence.GetSingleTopicSummaryAsync(topic.Id);
        return Created($"api/topics/{topic.Id}", created);
    }

    [HttpPut("topics/{id:int}")]
    public async Task<ActionResult<TopicSummaryDto>> UpdateTopic(int id, [FromBody] UpsertTopicRequest request)
    {
        var topic = await _db.Topics
            .Include(t => t.JournalEntries)
            .Include(t => t.PracticeRecords)
            .Include(t => t.RevisionSchedule)
            .Include(t => t.RevisionRecords)
            .Include(t => t.ProjectTopics)
            .FirstOrDefaultAsync(t => t.Id == id)
            ?? throw new KeyNotFoundException($"Topic {id} was not found.");

        var tech = await _db.Technologies.FindAsync(request.TechnologyId)
            ?? throw new KeyNotFoundException($"Technology {request.TechnologyId} was not found.");

        if (request.ParentTopicId == id)
        {
            throw new ValidationException("A topic cannot be its own parent.");
        }

        var now = DateTime.UtcNow;
        if (request.Status == TopicStatus.Mastered && topic.Status != TopicStatus.Mastered && !request.ForceManualStatusOverride)
        {
            var evidence = TopicIntelligenceService.EvaluateTopicEvidence(topic, new Dictionary<int, TopicStatus>(), now);
            if (!evidence.MeetsMasteryCriteria)
            {
                throw new ValidationException(
                    "Measured evidence does not yet support Mastered status ("
                    + string.Join("; ", evidence.MissingForMastery.Take(2))
                    + "). Complete remaining evidence or confirm manual override.");
            }
        }

        var previousStatus = topic.Status;
        topic.Name = request.Name.Trim();
        topic.Description = request.Description.Trim();
        topic.SectorId = tech.SectorId;
        topic.TechnologyId = tech.Id;
        topic.SubjectModuleId = request.SubjectModuleId;
        topic.ParentTopicId = request.ParentTopicId;
        topic.Difficulty = request.Difficulty;
        topic.Priority = request.Priority;
        topic.Status = request.Status;
        topic.IsManualStatusOverride = request.ForceManualStatusOverride;
        topic.ManualOverrideReason = request.ForceManualStatusOverride ? request.ManualOverrideReason : null;
        topic.EstimatedMinutes = request.EstimatedMinutes;
        if (request.Status != TopicStatus.NotStarted) topic.StartedAtUtc ??= now;
        if (request.Status == TopicStatus.Mastered) topic.CompletedAtUtc ??= now;
        topic.UpdatedAtUtc = now;

        if (request.PrerequisiteTopicIds != null)
        {
            var existingPrereqs = await _db.TopicRelationships
                .Where(r => r.TargetTopicId == id && r.RelationshipType == TopicRelationshipType.Prerequisite)
                .ToListAsync();
            _db.TopicRelationships.RemoveRange(existingPrereqs);

            foreach (var prereqId in request.PrerequisiteTopicIds.Distinct().Where(pid => pid != id))
            {
                if (await _db.Topics.AnyAsync(t => t.Id == prereqId))
                {
                    _db.TopicRelationships.Add(new TopicRelationship
                    {
                        SourceTopicId = prereqId,
                        TargetTopicId = id,
                        RelationshipType = TopicRelationshipType.Prerequisite,
                        Label = "prerequisite for",
                        Strength = 4
                    });
                }
            }
        }

        await _db.SaveChangesAsync();

        if (previousStatus != topic.Status)
        {
            var evtType = topic.Status == TopicStatus.Mastered ? "TopicMastered" : "StatusChanged";
            await _changelog.LogAsync(evtType, $"{topic.Name} -> {topic.Status}", $"Status changed from {previousStatus} to {topic.Status}.", topicId: topic.Id);
        }

        return Ok(await _intelligence.GetSingleTopicSummaryAsync(id));
    }

    [HttpPatch("topics/{id:int}/status")]
    public async Task<ActionResult<TopicSummaryDto>> UpdateTopicStatus(int id, [FromBody] UpdateTopicStatusRequest request)
    {
        var topic = await _db.Topics
            .Include(t => t.JournalEntries)
            .Include(t => t.PracticeRecords)
            .Include(t => t.RevisionSchedule)
            .Include(t => t.RevisionRecords)
            .Include(t => t.ProjectTopics)
            .FirstOrDefaultAsync(t => t.Id == id)
            ?? throw new KeyNotFoundException($"Topic {id} was not found.");

        var now = DateTime.UtcNow;
        if (request.Status == TopicStatus.Mastered && !request.ForceManualOverride)
        {
            var evidence = TopicIntelligenceService.EvaluateTopicEvidence(topic, new Dictionary<int, TopicStatus>(), now);
            if (!evidence.MeetsMasteryCriteria)
            {
                throw new ValidationException(
                    "Cannot mark Mastered without sufficient evidence ("
                    + string.Join("; ", evidence.MissingForMastery)
                    + "). Pass forceManualOverride=true to override manually.");
            }
        }

        var prev = topic.Status;
        topic.Status = request.Status;
        topic.IsManualStatusOverride = request.ForceManualOverride;
        topic.ManualOverrideReason = request.ForceManualOverride
            ? (string.IsNullOrWhiteSpace(request.OverrideReason) ? "Manual status override" : request.OverrideReason)
            : null;
        if (request.Status != TopicStatus.NotStarted) topic.StartedAtUtc ??= now;
        if (request.Status == TopicStatus.Mastered) topic.CompletedAtUtc ??= now;
        topic.UpdatedAtUtc = now;

        await _db.SaveChangesAsync();

        if (prev != topic.Status)
        {
            await _changelog.LogAsync(
                topic.Status == TopicStatus.Mastered ? "TopicMastered" : "StatusChanged",
                $"{topic.Name} marked {topic.Status}",
                topic.IsManualStatusOverride ? $"Manual override: {topic.ManualOverrideReason}" : "Backed by measured learning evidence.",
                topicId: topic.Id);
        }

        return Ok(await _intelligence.GetSingleTopicSummaryAsync(id));
    }

    [HttpPost("topics/{id:int}/archive")]
    public async Task<ActionResult<TopicSummaryDto>> ToggleArchiveTopic(int id, [FromQuery] bool archive = true)
    {
        var topic = await _db.Topics.FindAsync(id)
            ?? throw new KeyNotFoundException($"Topic {id} was not found.");

        topic.IsArchived = archive;
        topic.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return Ok(await _intelligence.GetSingleTopicSummaryAsync(id));
    }

    [HttpDelete("topics/{id:int}")]
    public async Task<IActionResult> DeleteTopic(int id, [FromQuery] bool confirmCascade = false)
    {
        var topic = await _db.Topics
            .Include(t => t.ChildTopics)
            .Include(t => t.JournalEntries)
            .Include(t => t.SessionTopics)
            .Include(t => t.PracticeRecords)
            .Include(t => t.ProjectTopics)
            .FirstOrDefaultAsync(t => t.Id == id)
            ?? throw new KeyNotFoundException($"Topic {id} was not found.");

        var hasHistory = topic.JournalEntries.Count > 0 || topic.SessionTopics.Count > 0 || topic.PracticeRecords.Count > 0 || topic.ProjectTopics.Count > 0;
        if (hasHistory && !confirmCascade)
        {
            throw new InvalidOperationException("This topic has associated study sessions, journal entries, practice history, or projects. Prefer archiving it, or pass confirmCascade=true to permanently delete.");
        }

        foreach (var child in topic.ChildTopics)
        {
            child.ParentTopicId = null;
        }

        var rels = await _db.TopicRelationships
            .Where(r => r.SourceTopicId == id || r.TargetTopicId == id)
            .ToListAsync();
        _db.TopicRelationships.RemoveRange(rels);

        _db.Topics.Remove(topic);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ==================== RELATIONSHIPS (HIVE MIND & PREREQUISITES) ====================

    [HttpGet("relationships")]
    public async Task<ActionResult<List<TopicRelationshipDto>>> GetRelationships([FromQuery] int? topicId = null)
    {
        var query = _db.TopicRelationships
            .AsNoTracking()
            .Include(r => r.SourceTopic)!.ThenInclude(t => t.Sector)
            .Include(r => r.TargetTopic)!.ThenInclude(t => t.Sector)
            .AsQueryable();

        if (topicId.HasValue)
        {
            query = query.Where(r => r.SourceTopicId == topicId.Value || r.TargetTopicId == topicId.Value);
        }

        var items = await query.OrderByDescending(r => r.CreatedAtUtc).ToListAsync();
        return Ok(items.Select(MapRelationship).ToList());
    }

    [HttpPost("relationships")]
    public async Task<ActionResult<TopicRelationshipDto>> CreateRelationship([FromBody] CreateRelationshipRequest request)
    {
        if (request.SourceTopicId == request.TargetTopicId)
        {
            throw new ValidationException("Cannot connect a topic to itself.");
        }

        var source = await _db.Topics.Include(t => t.Sector).FirstOrDefaultAsync(t => t.Id == request.SourceTopicId)
            ?? throw new KeyNotFoundException($"Source topic {request.SourceTopicId} was not found.");
        var target = await _db.Topics.Include(t => t.Sector).FirstOrDefaultAsync(t => t.Id == request.TargetTopicId)
            ?? throw new KeyNotFoundException($"Target topic {request.TargetTopicId} was not found.");

        if (await _db.TopicRelationships.AnyAsync(r =>
            r.SourceTopicId == request.SourceTopicId
            && r.TargetTopicId == request.TargetTopicId
            && r.RelationshipType == request.RelationshipType))
        {
            throw new InvalidOperationException("This exact relationship already exists between these two topics.");
        }

        var rel = new TopicRelationship
        {
            SourceTopicId = source.Id,
            TargetTopicId = target.Id,
            RelationshipType = request.RelationshipType,
            Label = string.IsNullOrWhiteSpace(request.Label) ? null : request.Label.Trim(),
            Strength = Math.Clamp(request.Strength, 1, 5),
            Notes = request.Notes?.Trim()
        };
        _db.TopicRelationships.Add(rel);
        await _db.SaveChangesAsync();

        rel.SourceTopic = source;
        rel.TargetTopic = target;

        await _changelog.LogAsync(
            "RelationshipAdded",
            $"Connected {source.Name} -> {target.Name}",
            $"Relationship: {request.RelationshipType} ({rel.Label ?? "direct link"}).",
            topicId: source.Id);

        return Created($"api/relationships/{rel.Id}", MapRelationship(rel));
    }

    [HttpDelete("relationships/{id:int}")]
    public async Task<IActionResult> DeleteRelationship(int id)
    {
        var rel = await _db.TopicRelationships.FindAsync(id)
            ?? throw new KeyNotFoundException($"Relationship {id} was not found.");

        _db.TopicRelationships.Remove(rel);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private static TopicRelationshipDto MapRelationship(TopicRelationship r) => new(
        r.Id,
        r.SourceTopicId,
        r.SourceTopic?.Name ?? $"#{r.SourceTopicId}",
        r.SourceTopic?.Sector?.Name ?? "General",
        r.TargetTopicId,
        r.TargetTopic?.Name ?? $"#{r.TargetTopicId}",
        r.TargetTopic?.Sector?.Name ?? "General",
        r.RelationshipType,
        r.Label,
        r.Strength,
        r.Notes,
        r.SourceTopic?.SectorId != r.TargetTopic?.SectorId
    );
}
