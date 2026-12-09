using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Services;

/// <summary>
/// Rule-based knowledge intelligence engine (zero external AI dependency).
/// Computes evidence-backed mastery readiness, knowledge gaps, weak topics,
/// prerequisite readiness, and sector coverage directly from unified Topic records.
/// </summary>
public class TopicIntelligenceService
{
    private readonly CarbonDbContext _db;

    public TopicIntelligenceService(CarbonDbContext db)
    {
        _db = db;
    }

    public async Task<List<TopicSummaryDto>> GetTopicSummariesAsync(bool includeArchived = false)
    {
        var now = DateTime.UtcNow;

        var query = _db.Topics
            .AsNoTracking()
            .Include(t => t.Sector)
            .Include(t => t.Technology)
            .Include(t => t.SubjectModule)
            .Include(t => t.ParentTopic)
            .Include(t => t.JournalEntries)
            .Include(t => t.PracticeRecords)
            .Include(t => t.RevisionSchedule)
            .Include(t => t.RevisionRecords)
            .Include(t => t.ProjectTopics)
            .Include(t => t.OutgoingRelationships)
            .Include(t => t.IncomingRelationships)
            .AsSplitQuery();

        if (!includeArchived)
        {
            query = query.Where(t => !t.IsArchived);
        }

        var topics = await query
            .OrderBy(t => t.Sector!.DisplayOrder)
            .ThenBy(t => t.Technology!.DisplayOrder)
            .ThenBy(t => t.Name)
            .ToListAsync();

        var topicStatusById = topics.ToDictionary(t => t.Id, t => t.Status);

        return topics.Select(t => MapTopicSummary(t, topicStatusById, now)).ToList();
    }

    public async Task<TopicSummaryDto?> GetSingleTopicSummaryAsync(int topicId)
    {
        var all = await GetTopicSummariesAsync(includeArchived: true);
        return all.FirstOrDefault(t => t.Id == topicId);
    }

    public static TopicSummaryDto MapTopicSummary(
        Topic t,
        IReadOnlyDictionary<int, TopicStatus> allTopicStatuses,
        DateTime nowUtc)
    {
        var evidence = EvaluateTopicEvidence(t, allTopicStatuses, nowUtc);
        var nextDue = t.RevisionSchedule?.NextRevisionDueUtc;
        var isOverdue = nextDue.HasValue && nextDue.Value < nowUtc && !(t.RevisionSchedule?.IsPaused ?? false);
        var appliedCount = t.ProjectTopics.Count(pt => pt.ApplicationLevel == TopicApplicationLevel.Applied);
        var connectionCount = t.OutgoingRelationships.Count + t.IncomingRelationships.Count;

        return new TopicSummaryDto(
            t.Id,
            t.Name,
            t.Slug,
            t.Description,
            t.SectorId,
            t.Sector?.Name ?? "General",
            t.Sector?.ColorHex ?? "#5df0a8",
            t.TechnologyId,
            t.Technology?.Name ?? "General",
            t.SubjectModuleId,
            t.SubjectModule?.Name,
            t.ParentTopicId,
            t.ParentTopic?.Name,
            t.Difficulty,
            t.Priority,
            t.Status,
            t.IsManualStatusOverride,
            t.ManualOverrideReason,
            t.EstimatedMinutes,
            t.ActualStudyMinutes,
            t.IsArchived,
            t.CreatedAtUtc,
            t.StartedAtUtc,
            t.CompletedAtUtc,
            t.JournalEntries.Count,
            t.PracticeRecords.Count,
            appliedCount,
            nextDue,
            isOverdue,
            connectionCount,
            evidence
        );
    }

    public static TopicEvidenceDto EvaluateTopicEvidence(
        Topic t,
        IReadOnlyDictionary<int, TopicStatus> allTopicStatuses,
        DateTime nowUtc)
    {
        var hasStudy = t.ActualStudyMinutes >= 15;
        var hasUnderstanding = t.JournalEntries.Any(j =>
            (!string.IsNullOrWhiteSpace(j.PersonalExplanation) || !string.IsNullOrWhiteSpace(j.FreeformContent))
            && j.SelfEvaluationRating >= 3);

        var recentPractices = t.PracticeRecords.OrderByDescending(p => p.PracticedAtUtc).ToList();
        var hasPractice = recentPractices.Any(p =>
            p.Outcome == PracticeOutcome.Passed || (p.SelfRating >= 4 && p.Outcome != PracticeOutcome.Failed))
            && (recentPractices.FirstOrDefault()?.Outcome != PracticeOutcome.Failed);

        var isRevisionOverdue = t.RevisionSchedule != null
            && !t.RevisionSchedule.IsPaused
            && t.RevisionSchedule.NextRevisionDueUtc < nowUtc;

        var hasRecall = t.RevisionRecords.Any(r => r.RecallQuality >= 3)
            && !isRevisionOverdue
            && (t.RevisionSchedule?.ConsecutiveStruggles ?? 0) == 0;

        var hasApplied = t.ProjectTopics.Any(pt =>
            pt.ApplicationLevel == TopicApplicationLevel.Applied
            || pt.ApplicationLevel == TopicApplicationLevel.Practiced);

        // Score across 5 evidence pillars (20 pts each = 100%)
        var score = (hasStudy ? 20 : 0)
                  + (hasUnderstanding ? 20 : 0)
                  + (hasPractice ? 20 : 0)
                  + (hasRecall ? 20 : 0)
                  + (hasApplied ? 20 : 0);

        var missing = new List<string>();
        if (!hasStudy) missing.Add("Log at least 15 minutes of tracked study time");
        if (!hasUnderstanding) missing.Add("Explain concept in your own words in Knowledge Journal (rating ≥ 3)");
        if (!hasPractice) missing.Add("Pass a Practice or Self-Assessment exercise without a recent failure");
        if (!hasRecall) missing.Add(isRevisionOverdue ? "Complete overdue Spaced Repetition revision" : "Complete at least 1 successful Spaced Repetition recall (rating ≥ 3)");
        if (!hasApplied) missing.Add("Apply or practice this topic in at least 1 Project or Coding Exercise");

        // Meets mastery when at least 4 of 5 pillars hold (including Understanding + Practice) and no overdue/struggling state
        var meetsMastery = hasUnderstanding && hasPractice && (hasRecall || hasApplied) && score >= 80 && !isRevisionOverdue && t.Status != TopicStatus.HaveProblems;

        var gapWarnings = new List<string>();
        if (t.Status == TopicStatus.HaveProblems)
        {
            gapWarnings.Add("Explicitly marked as 'Have Problems' — resolve open doubts or review core concepts.");
        }

        // 1. Unmet prerequisites check
        var incomingPrereqs = t.IncomingRelationships
            .Where(r => r.RelationshipType == TopicRelationshipType.Prerequisite)
            .Select(r => r.SourceTopicId)
            .ToList();
        var outgoingDependsOn = t.OutgoingRelationships
            .Where(r => r.RelationshipType == TopicRelationshipType.DependsOn)
            .Select(r => r.TargetTopicId)
            .ToList();

        var requiredPrereqIds = incomingPrereqs.Concat(outgoingDependsOn).Distinct().ToList();
        var unmetPrereqCount = requiredPrereqIds.Count(pid =>
            allTopicStatuses.TryGetValue(pid, out var st) && st == TopicStatus.NotStarted);

        if (t.Status != TopicStatus.NotStarted && unmetPrereqCount > 0)
        {
            gapWarnings.Add($"{unmetPrereqCount} prerequisite concept(s) have not been started yet.");
        }

        // 2. Repeated practice mistakes
        var weakPracticeCount = recentPractices.Count(p =>
            p.Outcome == PracticeOutcome.Failed
            || p.Outcome == PracticeOutcome.Partial
            || p.SelfRating <= 2
            || (p.ObjectiveScorePercent.HasValue && p.ObjectiveScorePercent.Value < 65));

        if (weakPracticeCount >= 2 || recentPractices.FirstOrDefault()?.Outcome == PracticeOutcome.Failed)
        {
            gapWarnings.Add("Weak or inconsistent practice results indicate a possible knowledge gap.");
        }

        // 3. Revision overdue or struggles
        if (isRevisionOverdue)
        {
            gapWarnings.Add("Spaced repetition revision is overdue.");
        }
        else if ((t.RevisionSchedule?.ConsecutiveStruggles ?? 0) > 0)
        {
            gapWarnings.Add("Struggled during most recent recall revision.");
        }

        // 4. Studied heavily without application or practice
        if (t.ActualStudyMinutes >= 60 && !hasPractice && !hasApplied)
        {
            gapWarnings.Add("60+ minutes studied without any practice assessment or project application.");
        }

        TopicStatus recommended;
        if (isRevisionOverdue || (t.RevisionSchedule != null && t.RevisionSchedule.NextRevisionDueUtc <= nowUtc.Date.AddDays(1) && t.Status != TopicStatus.NotStarted))
        {
            recommended = TopicStatus.RevisionDue;
        }
        else if (weakPracticeCount >= 1 || (t.RevisionSchedule?.ConsecutiveStruggles ?? 0) > 0)
        {
            recommended = TopicStatus.NeedsPractice;
        }
        else if (meetsMastery)
        {
            recommended = TopicStatus.Mastered;
        }
        else if (t.ActualStudyMinutes > 0 || t.JournalEntries.Count > 0 || t.PracticeRecords.Count > 0 || t.StartedAtUtc.HasValue)
        {
            recommended = TopicStatus.Learning;
        }
        else
        {
            recommended = TopicStatus.NotStarted;
        }

        return new TopicEvidenceDto(
            hasStudy,
            hasUnderstanding,
            hasPractice,
            hasRecall,
            hasApplied,
            score,
            meetsMastery,
            recommended,
            missing,
            gapWarnings
        );
    }

    public async Task<List<WeakTopicInsightDto>> GetWeakTopicsAsync()
    {
        var now = DateTime.UtcNow;
        var topics = await _db.Topics
            .AsNoTracking()
            .Where(t => !t.IsArchived)
            .Include(t => t.Sector)
            .Include(t => t.Technology)
            .Include(t => t.PracticeRecords)
            .Include(t => t.RevisionSchedule)
            .Include(t => t.RevisionRecords)
            .Include(t => t.JournalEntries)
            .Include(t => t.ProjectTopics)
            .AsSplitQuery()
            .ToListAsync();

        var insights = new List<WeakTopicInsightDto>();

        foreach (var t in topics)
        {
            var reasons = new List<string>();
            var failedOrPartial = t.PracticeRecords.Count(p =>
                p.Outcome == PracticeOutcome.Failed || p.Outcome == PracticeOutcome.Partial || p.SelfRating <= 2);

            var scoredPractices = t.PracticeRecords.Where(p => p.ObjectiveScorePercent.HasValue).ToList();
            double? avgScore = scoredPractices.Count > 0
                ? Math.Round(scoredPractices.Average(p => p.ObjectiveScorePercent!.Value), 1)
                : null;
            double? avgSelf = t.PracticeRecords.Count > 0
                ? Math.Round(t.PracticeRecords.Average(p => p.SelfRating), 1)
                : null;

            if (failedOrPartial >= 2)
            {
                reasons.Add($"{failedOrPartial} practice attempts resulted in mistakes or partial recall.");
            }
            else if (t.PracticeRecords.Any(p => p.Outcome == PracticeOutcome.Failed))
            {
                reasons.Add("Failed a practice assessment without a clean follow-up pass.");
            }

            if (avgScore.HasValue && avgScore.Value < 70)
            {
                reasons.Add($"Average objective practice score is {avgScore.Value}%.");
            }

            if (avgSelf.HasValue && avgSelf.Value <= 2.5)
            {
                reasons.Add($"Low self-assessment confidence ({avgSelf.Value}/5).");
            }

            var struggles = t.RevisionSchedule?.ConsecutiveStruggles ?? 0;
            if (struggles > 0)
            {
                reasons.Add($"Struggled on {struggles} consecutive spaced repetition recall(s).");
            }

            if (t.RevisionSchedule != null && !t.RevisionSchedule.IsPaused && t.RevisionSchedule.NextRevisionDueUtc < now.AddDays(-1))
            {
                var daysOver = Math.Max(1, (int)(now - t.RevisionSchedule.NextRevisionDueUtc).TotalDays);
                reasons.Add($"Revision is {daysOver} day(s) overdue — retention decay risk.");
            }

            if (t.Status == TopicStatus.HaveProblems)
            {
                reasons.Insert(0, "Marked as 'Have Problems' — flagged for immediate concept troubleshooting.");
            }
            else if (t.Status == TopicStatus.NeedsPractice && reasons.Count == 0)
            {
                reasons.Add("Marked as Needs Practice.");
            }

            if (reasons.Count > 0)
            {
                var action = struggles > 0 || (t.RevisionSchedule != null && t.RevisionSchedule.NextRevisionDueUtc < now)
                    ? "Run a guided recall session in Revision Center and update Journal takeaways."
                    : failedOrPartial > 0
                        ? "Complete a targeted Coding Exercise or Scenario Problem in Practice Center."
                        : "Write a fresh explanation from memory in Knowledge Journal.";

                insights.Add(new WeakTopicInsightDto(
                    t.Id,
                    t.Name,
                    t.Technology?.Name ?? "General",
                    t.Sector?.Name ?? "General",
                    t.Status,
                    t.ActualStudyMinutes,
                    avgScore,
                    avgSelf,
                    failedOrPartial,
                    struggles,
                    reasons,
                    action
                ));
            }
        }

        return insights
            .OrderByDescending(i => i.FailedOrPartialAttempts + i.ConsecutiveRevisionStruggles * 2 + i.Reasons.Count)
            .ToList();
    }
}
