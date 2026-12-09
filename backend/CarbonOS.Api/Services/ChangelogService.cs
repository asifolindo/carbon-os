using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Services;

public class ChangelogService
{
    private readonly CarbonDbContext _db;

    public ChangelogService(CarbonDbContext db)
    {
        _db = db;
    }

    public async Task LogAsync(
        string eventType,
        string title,
        string summary,
        int? topicId = null,
        int? projectId = null,
        bool isDemo = false)
    {
        _db.LearningChangelogs.Add(new LearningChangelog
        {
            EventType = eventType,
            Title = title,
            Summary = summary,
            TopicId = topicId,
            ProjectId = projectId,
            IsDemo = isDemo,
            OccurredAtUtc = DateTime.UtcNow
        });
        await _db.SaveChangesAsync();
        await EvaluateMilestonesAsync();
    }

    public async Task EvaluateMilestonesAsync()
    {
        var unachieved = await _db.Milestones.Where(m => m.AchievedAtUtc == null).ToListAsync();
        if (unachieved.Count == 0)
        {
            return;
        }

        var masteredCount = await _db.Topics.CountAsync(t => !t.IsArchived && t.Status == TopicStatus.Mastered);
        var totalStudyMins = await _db.StudySessions.SumAsync(s => (int?)s.DurationMinutes) ?? 0;
        var journalCount = await _db.JournalEntries.CountAsync();
        var appliedTopicCount = await _db.ProjectTopics
            .Where(pt => pt.ApplicationLevel == TopicApplicationLevel.Applied)
            .Select(pt => pt.TopicId)
            .Distinct()
            .CountAsync();

        var anyUnlocked = false;
        foreach (var m in unachieved)
        {
            var current = m.Category switch
            {
                "Mastery" => masteredCount,
                "StudyTime" => totalStudyMins,
                "Journal" => journalCount,
                "Project" => appliedTopicCount,
                _ => 0
            };

            if (current >= m.TargetThreshold)
            {
                m.AchievedAtUtc = DateTime.UtcNow;
                anyUnlocked = true;
            }
        }

        if (anyUnlocked)
        {
            await _db.SaveChangesAsync();
        }
    }

    public static string Slugify(string text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return Guid.NewGuid().ToString("N")[..8];
        }

        var chars = text.Trim().ToLowerInvariant()
            .Select(c => char.IsLetterOrDigit(c) ? c : '-')
            .ToArray();
        var raw = new string(chars);
        while (raw.Contains("--"))
        {
            raw = raw.Replace("--", "-");
        }
        var trimmed = raw.Trim('-');
        return string.IsNullOrEmpty(trimmed) ? Guid.NewGuid().ToString("N")[..8] : trimmed;
    }
}
