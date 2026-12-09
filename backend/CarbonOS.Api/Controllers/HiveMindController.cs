using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Enums;
using CarbonOS.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/hivemind")]
public class HiveMindController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly TopicIntelligenceService _intelligence;

    public HiveMindController(CarbonDbContext db, TopicIntelligenceService intelligence)
    {
        _db = db;
        _intelligence = intelligence;
    }

    [HttpGet]
    public async Task<ActionResult<HiveMindPayloadDto>> GetKnowledgeUniverse()
    {
        var now = DateTime.UtcNow;
        var summaries = await _intelligence.GetTopicSummariesAsync(includeArchived: false);
        var summaryMap = summaries.ToDictionary(t => t.Id);

        var rawEdges = await _db.TopicRelationships
            .AsNoTracking()
            .Where(r => !r.SourceTopic!.IsArchived && !r.TargetTopic!.IsArchived)
            .Include(r => r.SourceTopic)
            .Include(r => r.TargetTopic)
            .ToListAsync();

        var edges = rawEdges
            .Where(r => summaryMap.ContainsKey(r.SourceTopicId) && summaryMap.ContainsKey(r.TargetTopicId))
            .Select(r => new HiveMindEdgeDto(
                r.Id,
                r.SourceTopicId,
                r.TargetTopicId,
                r.SourceTopic!.Name,
                r.TargetTopic!.Name,
                r.RelationshipType,
                r.Label,
                r.Strength,
                r.SourceTopic.SectorId != r.TargetTopic.SectorId
            ))
            .ToList();

        var nodes = new List<HiveMindNodeDto>();
        var gaps = new List<KnowledgeGapInsightDto>();

        foreach (var s in summaries)
        {
            var gapReasons = new List<string>(s.Evidence.GapWarnings);
            if (s.ConnectionCount == 0)
            {
                gapReasons.Add("Isolated concept: no prerequisite or cross-concept relationships mapped yet.");
            }

            // Check important unstudied downstream/upstream foundation
            var dependentsBeingStudied = edges.Count(e =>
                e.Source == s.Id
                && e.RelationshipType == TopicRelationshipType.Prerequisite
                && summaryMap.TryGetValue(e.Target, out var dep)
                && dep.Status != TopicStatus.NotStarted);

            if (s.Status == TopicStatus.NotStarted && dependentsBeingStudied > 0)
            {
                gapReasons.Add($"Missing foundation: {dependentsBeingStudied} dependent topic(s) are already in progress while this prerequisite is unstudied.");
            }

            var isRevisionDue = s.Status == TopicStatus.RevisionDue
                || s.IsRevisionOverdue
                || (s.NextRevisionDueUtc.HasValue && s.NextRevisionDueUtc.Value <= now.Date.AddDays(1));

            nodes.Add(new HiveMindNodeDto(
                s.Id,
                s.Name,
                s.Slug,
                s.SectorId,
                s.SectorName,
                s.SectorColor,
                s.TechnologyId,
                s.TechnologyName,
                s.Difficulty,
                s.Priority,
                s.Status,
                s.IsManualStatusOverride,
                s.ActualStudyMinutes,
                s.EstimatedMinutes,
                s.ConnectionCount,
                s.AppliedProjectCount,
                s.JournalCount,
                s.PracticeCount,
                isRevisionDue,
                s.IsRevisionOverdue,
                gapReasons.Count > 0,
                gapReasons,
                s.Evidence.EvidenceScorePercent
            ));

            foreach (var reason in gapReasons)
            {
                var (cat, sev, act) = ClassifyGap(reason, s);
                gaps.Add(new KnowledgeGapInsightDto(
                    s.Id,
                    s.Name,
                    s.TechnologyName,
                    s.SectorName,
                    cat,
                    sev,
                    reason,
                    act
                ));
            }
        }

        var sectors = await _db.Sectors
            .AsNoTracking()
            .OrderBy(s => s.DisplayOrder)
            .ToListAsync();

        var coverage = sectors.Select(sec =>
        {
            var secTopics = summaries.Where(t => t.SectorId == sec.Id).ToList();
            var total = secTopics.Count;
            var explored = secTopics.Count(t => t.Status != TopicStatus.NotStarted);
            var mastered = secTopics.Count(t => t.Status == TopicStatus.Mastered);
            var applied = secTopics.Count(t => t.AppliedProjectCount > 0);
            return new SectorCoverageDto(
                sec.Id,
                sec.Name,
                sec.ColorHex,
                total,
                explored,
                mastered,
                applied,
                total == 0 ? 0 : Math.Round(explored * 100.0 / total, 1),
                total == 0 ? 0 : Math.Round(mastered * 100.0 / total, 1)
            );
        }).ToList();

        var orderedGaps = gaps
            .OrderBy(g => g.Severity == "High" ? 0 : g.Severity == "Medium" ? 1 : 2)
            .ThenBy(g => g.TopicName)
            .ToList();

        return Ok(new HiveMindPayloadDto(
            nodes,
            edges,
            coverage,
            orderedGaps,
            edges.Count(e => e.IsCrossSector),
            nodes.Count(n => n.ConnectionCount == 0),
            nodes.Count(n => n.AppliedProjectCount > 0)
        ));
    }

    private static (string Category, string Severity, string Action) ClassifyGap(string reason, TopicSummaryDto t)
    {
        if (reason.Contains("prerequisite", StringComparison.OrdinalIgnoreCase) || reason.Contains("Missing foundation", StringComparison.OrdinalIgnoreCase))
        {
            return ("Missing Prerequisite", "High", $"Study {t.Name} or complete its prerequisite foundation before advancing further.");
        }
        if (reason.Contains("practice", StringComparison.OrdinalIgnoreCase))
        {
            return ("Practice Weakness", "High", $"Run a focused Scenario or Coding Assessment on {t.Name} in Practice Center.");
        }
        if (reason.Contains("overdue", StringComparison.OrdinalIgnoreCase) || reason.Contains("recall", StringComparison.OrdinalIgnoreCase))
        {
            return ("Retention Decay", "Medium", $"Complete a recall session for {t.Name} in Revision Center.");
        }
        if (reason.Contains("Isolated", StringComparison.OrdinalIgnoreCase))
        {
            return ("Isolated Node", "Low", $"Connect {t.Name} to related prerequisites or cross-sector concepts in Hive Mind.");
        }
        return ("Unapplied Theory", "Medium", $"Demonstrate {t.Name} inside a Coding Exercise or Portfolio Project.");
    }
}
