using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Services;

public class SpacedRepetitionService
{
    private readonly CarbonDbContext _db;
    private readonly ChangelogService _changelog;

    public SpacedRepetitionService(CarbonDbContext db, ChangelogService changelog)
    {
        _db = db;
        _changelog = changelog;
    }

    public async Task<List<int>> GetConfiguredIntervalsAsync()
    {
        var settings = await _db.UserSettings.AsNoTracking().FirstOrDefaultAsync();
        return ParseIntervals(settings?.RevisionIntervalsCsv);
    }

    public static List<int> ParseIntervals(string? csv)
    {
        if (string.IsNullOrWhiteSpace(csv))
        {
            return new List<int> { 1, 3, 7, 14, 30 };
        }

        var parsed = csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(s => int.TryParse(s, out var v) && v >= 1 && v <= 365 ? v : -1)
            .Where(v => v > 0)
            .Distinct()
            .OrderBy(v => v)
            .ToList();

        return parsed.Count > 0 ? parsed : new List<int> { 1, 3, 7, 14, 30 };
    }

    public static (int NewStepIndex, int NewIntervalDays, double NewEaseFactor, int NewConsecutiveStruggles) CalculateNextRevision(
        int currentStepIndex,
        int currentIntervalDays,
        double currentEaseFactor,
        int consecutiveStruggles,
        int recallQuality,
        IReadOnlyList<int> intervals)
    {
        var ladder = intervals.Count > 0 ? intervals : new[] { 1, 3, 7, 14, 30 };
        var quality = Math.Clamp(recallQuality, 1, 5);
        var ease = currentEaseFactor <= 0 ? 2.5 : currentEaseFactor;

        if (quality <= 2)
        {
            // Struggled or forgot: pull revision earlier
            var newStep = quality == 1 ? 0 : Math.Max(0, currentStepIndex - 1);
            var newInterval = quality == 1 ? ladder[0] : Math.Max(ladder[0], Math.Min(ladder[newStep], Math.Max(1, currentIntervalDays / 2)));
            var newEase = Math.Max(1.3, Math.Round(ease - (quality == 1 ? 0.3 : 0.15), 2));
            return (newStep, newInterval, newEase, consecutiveStruggles + 1);
        }

        if (quality == 3)
        {
            // Recalled with effort: advance cautiously
            var nextStep = consecutiveStruggles > 0
                ? Math.Min(currentStepIndex, ladder.Count - 1)
                : Math.Min(currentStepIndex + 1, ladder.Count - 1);
            var nextInterval = ladder[nextStep];
            var newEase = Math.Max(1.3, Math.Round(ease - 0.05, 2));
            return (nextStep, nextInterval, newEase, 0);
        }

        // Quality 4 (Strong) or 5 (Instant mastery)
        var stepJump = quality == 5 && currentStepIndex >= 1 ? 2 : 1;
        var targetStep = currentStepIndex + stepJump;
        var updatedEase = Math.Min(3.2, Math.Round(ease + (quality == 5 ? 0.15 : 0.05), 2));

        int calculatedDays;
        int boundedStep;
        if (targetStep < ladder.Count)
        {
            boundedStep = targetStep;
            calculatedDays = ladder[boundedStep];
        }
        else
        {
            boundedStep = ladder.Count - 1;
            var baseDays = Math.Max(currentIntervalDays, ladder[^1]);
            calculatedDays = Math.Min(120, (int)Math.Round(baseDays * (quality == 5 ? updatedEase : Math.Max(1.5, updatedEase * 0.75))));
        }

        return (boundedStep, Math.Max(1, calculatedDays), updatedEase, 0);
    }

    public async Task<RevisionScheduleDto> EnsureOrScheduleTopicAsync(int topicId, int? initialDays = null)
    {
        var topic = await _db.Topics
            .Include(t => t.Sector)
            .Include(t => t.Technology)
            .Include(t => t.JournalEntries)
            .Include(t => t.RevisionSchedule)
            .FirstOrDefaultAsync(t => t.Id == topicId)
            ?? throw new KeyNotFoundException($"Topic {topicId} was not found.");

        var intervals = await GetConfiguredIntervalsAsync();
        var days = initialDays ?? intervals[0];
        var now = DateTime.UtcNow;

        if (topic.RevisionSchedule == null)
        {
            topic.RevisionSchedule = new RevisionSchedule
            {
                TopicId = topic.Id,
                CurrentStepIndex = 0,
                CurrentIntervalDays = days,
                EaseFactor = 2.5,
                NextRevisionDueUtc = now.AddDays(days),
                IsPaused = false
            };
            _db.RevisionSchedules.Add(topic.RevisionSchedule);
        }
        else
        {
            topic.RevisionSchedule.IsPaused = false;
            if (initialDays.HasValue)
            {
                topic.RevisionSchedule.CurrentIntervalDays = days;
                topic.RevisionSchedule.NextRevisionDueUtc = now.AddDays(days);
            }
        }

        if (topic.Status == TopicStatus.NotStarted)
        {
            topic.Status = TopicStatus.Learning;
            topic.StartedAtUtc ??= now;
        }

        await _db.SaveChangesAsync();
        return MapSchedule(topic.RevisionSchedule, topic, now);
    }

    public async Task<RevisionRecordDto> CompleteRevisionAsync(CompleteRevisionRequest request)
    {
        var topic = await _db.Topics
            .Include(t => t.Sector)
            .Include(t => t.Technology)
            .Include(t => t.RevisionSchedule)
            .Include(t => t.JournalEntries)
            .Include(t => t.PracticeRecords)
            .Include(t => t.RevisionRecords)
            .Include(t => t.ProjectTopics)
            .FirstOrDefaultAsync(t => t.Id == request.TopicId)
            ?? throw new KeyNotFoundException($"Topic {request.TopicId} was not found.");

        var intervals = await GetConfiguredIntervalsAsync();
        var now = DateTime.UtcNow;

        var schedule = topic.RevisionSchedule;
        if (schedule == null)
        {
            schedule = new RevisionSchedule
            {
                TopicId = topic.Id,
                CurrentStepIndex = 0,
                CurrentIntervalDays = intervals[0],
                EaseFactor = 2.5,
                NextRevisionDueUtc = now
            };
            topic.RevisionSchedule = schedule;
            _db.RevisionSchedules.Add(schedule);
        }

        var prevInterval = schedule.CurrentIntervalDays;
        var calc = CalculateNextRevision(
            schedule.CurrentStepIndex,
            schedule.CurrentIntervalDays,
            schedule.EaseFactor,
            schedule.ConsecutiveStruggles,
            request.RecallQuality,
            intervals);

        var nextDue = now.AddDays(calc.NewIntervalDays);

        schedule.CurrentStepIndex = calc.NewStepIndex;
        schedule.CurrentIntervalDays = calc.NewIntervalDays;
        schedule.EaseFactor = calc.NewEaseFactor;
        schedule.ConsecutiveStruggles = calc.NewConsecutiveStruggles;
        schedule.LastRevisedAtUtc = now;
        schedule.LastRecallQuality = request.RecallQuality;
        schedule.NextRevisionDueUtc = nextDue;
        schedule.TotalRevisionsCompleted += 1;

        var record = new RevisionRecord
        {
            TopicId = topic.Id,
            RevisedAtUtc = now,
            PromptTypeUsed = request.PromptTypeUsed,
            RecallNotes = request.RecallNotes,
            ForgottenDetails = request.ForgottenDetails,
            RecallQuality = request.RecallQuality,
            PreviousIntervalDays = prevInterval,
            NewIntervalDays = calc.NewIntervalDays,
            NextScheduledAtUtc = nextDue,
            DurationMinutes = request.DurationMinutes,
            IsDemo = false
        };
        _db.RevisionRecords.Add(record);
        topic.RevisionRecords.Add(record);

        // Update Topic status dynamically unless user explicitly locked manual override
        if (!topic.IsManualStatusOverride)
        {
            if (request.RecallQuality <= 2)
            {
                topic.Status = TopicStatus.NeedsPractice;
            }
            else
            {
                var emptyMap = new Dictionary<int, TopicStatus>();
                var evidence = TopicIntelligenceService.EvaluateTopicEvidence(topic, emptyMap, now);
                if (evidence.MeetsMasteryCriteria)
                {
                    topic.Status = TopicStatus.Mastered;
                    topic.CompletedAtUtc ??= now;
                }
                else if (topic.Status == TopicStatus.RevisionDue || topic.Status == TopicStatus.NotStarted)
                {
                    topic.Status = TopicStatus.Learning;
                }
            }
        }

        topic.UpdatedAtUtc = now;
        await _db.SaveChangesAsync();

        await _changelog.LogAsync(
            "RevisionCompleted",
            $"Revised {topic.Name} (Recall {request.RecallQuality}/5)",
            $"Next revision scheduled in {calc.NewIntervalDays} day(s) ({nextDue:yyyy-MM-dd}).",
            topicId: topic.Id);

        return new RevisionRecordDto(
            record.Id,
            topic.Id,
            topic.Name,
            topic.Technology?.Name ?? "General",
            record.RevisedAtUtc,
            record.PromptTypeUsed,
            record.RecallNotes,
            record.ForgottenDetails,
            record.RecallQuality,
            record.PreviousIntervalDays,
            record.NewIntervalDays,
            record.NextScheduledAtUtc,
            record.DurationMinutes,
            record.IsDemo
        );
    }

    public static RevisionScheduleDto MapSchedule(RevisionSchedule s, Topic t, DateTime nowUtc)
    {
        var startOfTomorrow = nowUtc.Date.AddDays(1);
        var isOverdue = !s.IsPaused && s.NextRevisionDueUtc < nowUtc.Date;
        var isDueToday = !s.IsPaused && !isOverdue && s.NextRevisionDueUtc < startOfTomorrow;
        var takeaways = t.JournalEntries
            .OrderByDescending(j => j.UpdatedAtUtc)
            .Select(j => !string.IsNullOrWhiteSpace(j.KeyTakeaways) ? j.KeyTakeaways : j.PersonalExplanation)
            .FirstOrDefault();

        return new RevisionScheduleDto(
            s.Id,
            t.Id,
            t.Name,
            t.Technology?.Name ?? "General",
            t.Sector?.Name ?? "General",
            t.Status,
            s.CurrentStepIndex,
            s.CurrentIntervalDays,
            s.EaseFactor,
            s.NextRevisionDueUtc,
            s.LastRevisedAtUtc,
            s.LastRecallQuality,
            s.ConsecutiveStruggles,
            s.TotalRevisionsCompleted,
            isOverdue,
            isDueToday,
            takeaways
        );
    }
}
