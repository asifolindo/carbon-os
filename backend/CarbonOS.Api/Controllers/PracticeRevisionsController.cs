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
public class PracticeRevisionsController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly SpacedRepetitionService _revisions;
    private readonly ChangelogService _changelog;

    public PracticeRevisionsController(
        CarbonDbContext db,
        SpacedRepetitionService revisions,
        ChangelogService changelog)
    {
        _db = db;
        _revisions = revisions;
        _changelog = changelog;
    }

    // ==================== PRACTICE PROMPTS (FLASHCARDS / QUIZZES / TASKS) ====================

    [HttpGet("practice/prompts")]
    public async Task<ActionResult<List<PracticePromptDto>>> GetPrompts(
        [FromQuery] int? topicId = null,
        [FromQuery] PracticeType? practiceType = null)
    {
        var query = _db.PracticePrompts
            .AsNoTracking()
            .Include(p => p.Topic)!.ThenInclude(t => t.Technology)
            .AsQueryable();

        if (topicId.HasValue)
            query = query.Where(p => p.TopicId == topicId.Value);
        if (practiceType.HasValue)
            query = query.Where(p => p.PracticeType == practiceType.Value);

        var items = await query.OrderByDescending(p => p.CreatedAtUtc).ToListAsync();
        return Ok(items.Select(MapPracticePrompt).ToList());
    }

    [HttpPost("practice/prompts")]
    public async Task<ActionResult<PracticePromptDto>> CreatePrompt([FromBody] UpsertPracticePromptRequest request)
    {
        var topic = await _db.Topics.Include(t => t.Technology).FirstOrDefaultAsync(t => t.Id == request.TopicId)
            ?? throw new KeyNotFoundException($"Topic {request.TopicId} was not found.");

        var prompt = new PracticePrompt
        {
            TopicId = topic.Id,
            PracticeType = request.PracticeType,
            PromptText = request.PromptText.Trim(),
            ReferenceAnswer = request.ReferenceAnswer.Trim(),
            OptionsJson = request.Options is { Count: > 0 } ? JsonSerializer.Serialize(request.Options) : null,
            CorrectOptionIndex = request.CorrectOptionIndex,
            Difficulty = request.Difficulty,
            IsDemo = false
        };

        _db.PracticePrompts.Add(prompt);
        await _db.SaveChangesAsync();
        prompt.Topic = topic;

        return Created($"api/practice/prompts/{prompt.Id}", MapPracticePrompt(prompt));
    }

    [HttpDelete("practice/prompts/{id:int}")]
    public async Task<IActionResult> DeletePrompt(int id)
    {
        var prompt = await _db.PracticePrompts.FindAsync(id)
            ?? throw new KeyNotFoundException($"Practice prompt {id} was not found.");

        var linkedRecords = await _db.PracticeRecords.Where(r => r.PracticePromptId == id).ToListAsync();
        foreach (var r in linkedRecords) r.PracticePromptId = null;

        _db.PracticePrompts.Remove(prompt);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ==================== PRACTICE RECORDS ====================

    [HttpGet("practice/records")]
    public async Task<ActionResult<List<PracticeRecordDto>>> GetPracticeRecords(
        [FromQuery] int? topicId = null,
        [FromQuery] PracticeType? practiceType = null,
        [FromQuery] PracticeOutcome? outcome = null)
    {
        var query = _db.PracticeRecords
            .AsNoTracking()
            .Include(r => r.Topic)!.ThenInclude(t => t.Technology)
            .AsQueryable();

        if (topicId.HasValue)
            query = query.Where(r => r.TopicId == topicId.Value);
        if (practiceType.HasValue)
            query = query.Where(r => r.PracticeType == practiceType.Value);
        if (outcome.HasValue)
            query = query.Where(r => r.Outcome == outcome.Value);

        var items = await query.OrderByDescending(r => r.PracticedAtUtc).ToListAsync();
        return Ok(items.Select(MapPracticeRecord).ToList());
    }

    [HttpPost("practice/records")]
    public async Task<ActionResult<PracticeRecordDto>> CreatePracticeRecord([FromBody] CreatePracticeRecordRequest request)
    {
        var topic = await _db.Topics
            .Include(t => t.Technology)
            .Include(t => t.JournalEntries)
            .Include(t => t.PracticeRecords)
            .Include(t => t.RevisionSchedule)
            .Include(t => t.RevisionRecords)
            .Include(t => t.ProjectTopics)
            .FirstOrDefaultAsync(t => t.Id == request.TopicId)
            ?? throw new KeyNotFoundException($"Topic {request.TopicId} was not found.");

        var now = DateTime.UtcNow;
        var nextAction = !string.IsNullOrWhiteSpace(request.RecommendedNextAction)
            ? request.RecommendedNextAction.Trim()
            : GenerateRecommendedNextAction(request.Outcome, request.SelfRating, request.ObjectiveScorePercent, topic.Name);

        var record = new PracticeRecord
        {
            TopicId = topic.Id,
            PracticePromptId = request.PracticePromptId,
            PracticeType = request.PracticeType,
            PracticedAtUtc = now,
            QuestionOrTask = request.QuestionOrTask.Trim(),
            UserAnswer = request.UserAnswer,
            Outcome = request.Outcome,
            ObjectiveScorePercent = request.ObjectiveScorePercent,
            SelfRating = Math.Clamp(request.SelfRating, 1, 5),
            Mistakes = request.Mistakes.Trim(),
            WeakPoints = request.WeakPoints.Trim(),
            Notes = request.Notes.Trim(),
            RecommendedNextAction = nextAction,
            IsDemo = false
        };

        _db.PracticeRecords.Add(record);
        topic.PracticeRecords.Add(record);

        if (!topic.IsManualStatusOverride)
        {
            if (record.Outcome == PracticeOutcome.Failed || record.SelfRating <= 2 || (record.ObjectiveScorePercent.HasValue && record.ObjectiveScorePercent.Value < 60))
            {
                topic.Status = TopicStatus.NeedsPractice;
                topic.StartedAtUtc ??= now;
            }
            else
            {
                var evidence = TopicIntelligenceService.EvaluateTopicEvidence(topic, new Dictionary<int, TopicStatus>(), now);
                if (evidence.MeetsMasteryCriteria)
                {
                    topic.Status = TopicStatus.Mastered;
                    topic.CompletedAtUtc ??= now;
                }
                else if (topic.Status == TopicStatus.NotStarted || topic.Status == TopicStatus.NeedsPractice)
                {
                    topic.Status = TopicStatus.Learning;
                    topic.StartedAtUtc ??= now;
                }
            }
        }

        // Automatically enroll practiced topic into spaced repetition if not scheduled yet
        if (topic.RevisionSchedule == null && record.Outcome != PracticeOutcome.Failed)
        {
            var intervals = await _revisions.GetConfiguredIntervalsAsync();
            var initialDays = record.Outcome == PracticeOutcome.Partial ? 1 : intervals[0];
            _db.RevisionSchedules.Add(new RevisionSchedule
            {
                TopicId = topic.Id,
                CurrentStepIndex = 0,
                CurrentIntervalDays = initialDays,
                EaseFactor = 2.5,
                NextRevisionDueUtc = now.AddDays(initialDays)
            });
        }

        topic.UpdatedAtUtc = now;
        await _db.SaveChangesAsync();

        record.Topic = topic;
        await _changelog.LogAsync(
            "PracticeCompleted",
            $"Practiced {topic.Name} ({record.PracticeType})",
            $"Result: {record.Outcome}, Self-rating: {record.SelfRating}/5"
            + (record.ObjectiveScorePercent.HasValue ? $", Objective score: {record.ObjectiveScorePercent}%." : "."),
            topicId: topic.Id);

        return Created($"api/practice/records/{record.Id}", MapPracticeRecord(record));
    }

    [HttpDelete("practice/records/{id:int}")]
    public async Task<IActionResult> DeletePracticeRecord(int id)
    {
        var rec = await _db.PracticeRecords.FindAsync(id)
            ?? throw new KeyNotFoundException($"Practice record {id} was not found.");

        _db.PracticeRecords.Remove(rec);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ==================== REVISION & RETENTION CENTER ====================

    [HttpGet("revisions/queue")]
    public async Task<ActionResult<object>> GetRevisionQueue()
    {
        var now = DateTime.UtcNow;
        var schedules = await _db.RevisionSchedules
            .AsNoTracking()
            .Where(s => !s.IsPaused && !s.Topic!.IsArchived)
            .Include(s => s.Topic)!.ThenInclude(t => t.Technology)
            .Include(s => s.Topic)!.ThenInclude(t => t.Sector)
            .Include(s => s.Topic)!.ThenInclude(t => t.JournalEntries)
            .OrderBy(s => s.NextRevisionDueUtc)
            .ToListAsync();

        var mapped = schedules.Select(s => SpacedRepetitionService.MapSchedule(s, s.Topic!, now)).ToList();

        var history = await _db.RevisionRecords
            .AsNoTracking()
            .Include(r => r.Topic)!.ThenInclude(t => t.Technology)
            .OrderByDescending(r => r.RevisedAtUtc)
            .Take(40)
            .ToListAsync();

        var intervals = await _revisions.GetConfiguredIntervalsAsync();

        return Ok(new
        {
            configuredIntervalsDays = intervals,
            overdue = mapped.Where(m => m.IsOverdue).ToList(),
            dueToday = mapped.Where(m => m.IsDueToday).ToList(),
            upcoming = mapped.Where(m => !m.IsOverdue && !m.IsDueToday).ToList(),
            history = history.Select(r => new RevisionRecordDto(
                r.Id,
                r.TopicId,
                r.Topic?.Name ?? $"Topic #{r.TopicId}",
                r.Topic?.Technology?.Name ?? "General",
                r.RevisedAtUtc,
                r.PromptTypeUsed,
                r.RecallNotes,
                r.ForgottenDetails,
                r.RecallQuality,
                r.PreviousIntervalDays,
                r.NewIntervalDays,
                r.NextScheduledAtUtc,
                r.DurationMinutes,
                r.IsDemo
            )).ToList()
        });
    }

    [HttpPost("revisions/schedule/{topicId:int}")]
    public async Task<ActionResult<RevisionScheduleDto>> ScheduleTopic(int topicId, [FromQuery] int? inDays = null)
        => Ok(await _revisions.EnsureOrScheduleTopicAsync(topicId, inDays));

    [HttpPost("revisions/complete")]
    public async Task<ActionResult<RevisionRecordDto>> CompleteRevision([FromBody] CompleteRevisionRequest request)
        => Ok(await _revisions.CompleteRevisionAsync(request));

    private static string GenerateRecommendedNextAction(PracticeOutcome outcome, int selfRating, int? score, string topicName)
    {
        if (outcome == PracticeOutcome.Failed || (score.HasValue && score.Value < 60) || selfRating <= 2)
        {
            return $"Revisit {topicName} in Knowledge Journal, clarify confusing areas, and retry a Coding/Scenario exercise tomorrow.";
        }
        if (outcome == PracticeOutcome.Partial || selfRating == 3)
        {
            return $"Schedule a short 1-day recall check on {topicName} focusing on the noted weak points.";
        }
        return $"Apply {topicName} inside an active Project task and retain via Spaced Repetition.";
    }

    public static PracticePromptDto MapPracticePrompt(PracticePrompt p)
    {
        List<string>? options = null;
        if (!string.IsNullOrWhiteSpace(p.OptionsJson))
        {
            try { options = JsonSerializer.Deserialize<List<string>>(p.OptionsJson); } catch { }
        }

        return new PracticePromptDto(
            p.Id,
            p.TopicId,
            p.Topic?.Name ?? $"Topic #{p.TopicId}",
            p.Topic?.Technology?.Name ?? "General",
            p.PracticeType,
            p.PromptText,
            p.ReferenceAnswer,
            options,
            p.CorrectOptionIndex,
            p.Difficulty,
            p.IsDemo
        );
    }

    public static PracticeRecordDto MapPracticeRecord(PracticeRecord r) => new(
        r.Id,
        r.TopicId,
        r.Topic?.Name ?? $"Topic #{r.TopicId}",
        r.Topic?.Technology?.Name ?? "General",
        r.PracticePromptId,
        r.PracticeType,
        r.PracticedAtUtc,
        r.QuestionOrTask,
        r.UserAnswer,
        r.Outcome,
        r.ObjectiveScorePercent,
        r.SelfRating,
        r.Mistakes,
        r.WeakPoints,
        r.Notes,
        r.RecommendedNextAction,
        r.IsDemo
    );
}
