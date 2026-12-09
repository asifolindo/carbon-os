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
[Route("api/roadmap/paths")]
public class RoadmapController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly TopicIntelligenceService _intelligence;

    public RoadmapController(CarbonDbContext db, TopicIntelligenceService intelligence)
    {
        _db = db;
        _intelligence = intelligence;
    }

    [HttpGet]
    public async Task<ActionResult<List<LearningPathDto>>> GetPaths()
    {
        var summaries = (await _intelligence.GetTopicSummariesAsync(includeArchived: true))
            .ToDictionary(t => t.Id);

        var prereqsByTarget = (await _db.TopicRelationships
            .AsNoTracking()
            .Where(r => r.RelationshipType == TopicRelationshipType.Prerequisite)
            .ToListAsync())
            .GroupBy(r => r.TargetTopicId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.SourceTopicId).ToList());

        var paths = await _db.LearningPaths
            .AsNoTracking()
            .Include(p => p.PathTopics)
            .OrderByDescending(p => p.IsActive)
            .ThenBy(p => p.Id)
            .ToListAsync();

        var result = paths.Select(p => MapPath(p, summaries, prereqsByTarget)).ToList();
        return Ok(result);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<LearningPathDto>> GetPath(int id)
    {
        var all = await GetPaths();
        var list = (all.Result as OkObjectResult)?.Value as List<LearningPathDto>;
        var found = list?.FirstOrDefault(p => p.Id == id)
            ?? throw new KeyNotFoundException($"Learning path {id} was not found.");
        return Ok(found);
    }

    [HttpPost]
    public async Task<ActionResult<LearningPathDto>> CreatePath([FromBody] UpsertLearningPathRequest request)
    {
        if (request.IsActive)
        {
            await DeactivateAllPathsAsync();
        }

        var path = new LearningPath
        {
            Name = request.Name.Trim(),
            Description = request.Description.Trim(),
            TargetRole = request.TargetRole.Trim(),
            IsPredefined = false,
            IsActive = request.IsActive,
            EstimatedHours = request.EstimatedHours
        };
        _db.LearningPaths.Add(path);
        await _db.SaveChangesAsync();

        return Created($"api/roadmap/paths/{path.Id}", new LearningPathDto(
            path.Id, path.Name, path.Description, path.TargetRole, path.IsPredefined, path.IsActive,
            path.EstimatedHours, 0, 0, 0, 0, 0, 0, new List<LearningPathStepDto>()));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<LearningPathDto>> UpdatePath(int id, [FromBody] UpsertLearningPathRequest request)
    {
        var path = await _db.LearningPaths.FindAsync(id)
            ?? throw new KeyNotFoundException($"Learning path {id} was not found.");

        if (request.IsActive && !path.IsActive)
        {
            await DeactivateAllPathsAsync();
        }

        path.Name = request.Name.Trim();
        path.Description = request.Description.Trim();
        path.TargetRole = request.TargetRole.Trim();
        path.IsActive = request.IsActive;
        path.EstimatedHours = request.EstimatedHours;
        await _db.SaveChangesAsync();

        return await GetPath(id);
    }

    [HttpPost("{id:int}/activate")]
    public async Task<ActionResult<LearningPathDto>> SetActivePath(int id)
    {
        var path = await _db.LearningPaths.FindAsync(id)
            ?? throw new KeyNotFoundException($"Learning path {id} was not found.");

        await DeactivateAllPathsAsync();
        path.IsActive = true;
        await _db.SaveChangesAsync();

        return await GetPath(id);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeletePath(int id)
    {
        var path = await _db.LearningPaths.FindAsync(id)
            ?? throw new KeyNotFoundException($"Learning path {id} was not found.");

        _db.LearningPaths.Remove(path);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    [HttpPost("{id:int}/steps")]
    public async Task<ActionResult<LearningPathDto>> AddTopicToPath(int id, [FromBody] AddTopicToPathRequest request)
    {
        var path = await _db.LearningPaths
            .Include(p => p.PathTopics)
            .FirstOrDefaultAsync(p => p.Id == id)
            ?? throw new KeyNotFoundException($"Learning path {id} was not found.");

        if (!await _db.Topics.AnyAsync(t => t.Id == request.TopicId))
        {
            throw new KeyNotFoundException($"Topic {request.TopicId} was not found.");
        }

        if (path.PathTopics.Any(pt => pt.TopicId == request.TopicId))
        {
            throw new InvalidOperationException("This central topic is already included in this learning path.");
        }

        var nextOrder = path.PathTopics.Count == 0 ? 1 : path.PathTopics.Max(x => x.OrderIndex) + 1;
        _db.LearningPathTopics.Add(new LearningPathTopic
        {
            LearningPathId = id,
            TopicId = request.TopicId,
            StageTitle = string.IsNullOrWhiteSpace(request.StageTitle) ? "Core Stage" : request.StageTitle.Trim(),
            OrderIndex = nextOrder,
            IsRequired = request.IsRequired,
            Notes = request.Notes?.Trim()
        });
        await _db.SaveChangesAsync();

        return await GetPath(id);
    }

    [HttpPut("{id:int}/reorder")]
    public async Task<ActionResult<LearningPathDto>> ReorderSteps(int id, [FromBody] ReorderPathStepsRequest request)
    {
        var steps = await _db.LearningPathTopics
            .Where(s => s.LearningPathId == id)
            .ToListAsync();

        var stepMap = steps.ToDictionary(s => s.Id);
        var order = 1;
        foreach (var stepId in request.OrderedStepIds)
        {
            if (stepMap.TryGetValue(stepId, out var step))
            {
                step.OrderIndex = order++;
            }
        }
        foreach (var remaining in steps.Where(s => !request.OrderedStepIds.Contains(s.Id)).OrderBy(s => s.OrderIndex))
        {
            remaining.OrderIndex = order++;
        }

        await _db.SaveChangesAsync();
        return await GetPath(id);
    }

    [HttpDelete("{id:int}/steps/{stepId:int}")]
    public async Task<ActionResult<LearningPathDto>> RemoveStep(int id, int stepId)
    {
        var step = await _db.LearningPathTopics
            .FirstOrDefaultAsync(s => s.LearningPathId == id && s.Id == stepId)
            ?? throw new KeyNotFoundException($"Learning path step {stepId} was not found.");

        _db.LearningPathTopics.Remove(step);
        await _db.SaveChangesAsync();

        return await GetPath(id);
    }

    private async Task DeactivateAllPathsAsync()
    {
        var active = await _db.LearningPaths.Where(p => p.IsActive).ToListAsync();
        foreach (var p in active) p.IsActive = false;
    }

    private static LearningPathDto MapPath(
        LearningPath p,
        IReadOnlyDictionary<int, TopicSummaryDto> summaries,
        IReadOnlyDictionary<int, List<int>> prereqsByTarget)
    {
        var steps = new List<LearningPathStepDto>();
        foreach (var pt in p.PathTopics.OrderBy(x => x.OrderIndex))
        {
            if (!summaries.TryGetValue(pt.TopicId, out var topicSummary))
            {
                continue;
            }

            var unmet = new List<int>();
            if (prereqsByTarget.TryGetValue(pt.TopicId, out var reqIds))
            {
                foreach (var reqId in reqIds)
                {
                    if (summaries.TryGetValue(reqId, out var reqTopic) && reqTopic.Status != TopicStatus.Mastered)
                    {
                        unmet.Add(reqId);
                    }
                }
            }

            steps.Add(new LearningPathStepDto(
                pt.Id,
                pt.TopicId,
                pt.StageTitle,
                pt.OrderIndex,
                pt.IsRequired,
                pt.Notes,
                topicSummary,
                unmet
            ));
        }

        var total = steps.Count;
        var mastered = steps.Count(s => s.Topic.Status == TopicStatus.Mastered);
        var inProg = steps.Count(s => s.Topic.Status != TopicStatus.NotStarted && s.Topic.Status != TopicStatus.Mastered);
        var pct = total == 0 ? 0 : Math.Round((mastered * 100.0) / total, 1);

        return new LearningPathDto(
            p.Id,
            p.Name,
            p.Description,
            p.TargetRole,
            p.IsPredefined,
            p.IsActive,
            p.EstimatedHours,
            total,
            mastered,
            inProg,
            pct,
            steps.Sum(s => s.Topic.EstimatedMinutes),
            steps.Sum(s => s.Topic.ActualStudyMinutes),
            steps
        );
    }
}
