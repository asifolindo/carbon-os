using System.Globalization;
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
public class DashboardAnalyticsController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly TopicIntelligenceService _intelligence;
    private readonly StudyTimerService _timer;
    private readonly DataManagementService _dataManagement;

    public DashboardAnalyticsController(
        CarbonDbContext db,
        TopicIntelligenceService intelligence,
        StudyTimerService timer,
        DataManagementService dataManagement)
    {
        _db = db;
        _intelligence = intelligence;
        _timer = timer;
        _dataManagement = dataManagement;
    }

    private TimeSpan GetClientTzOffset()
    {
        if (Request?.Headers != null &&
            Request.Headers.TryGetValue("X-Timezone-Offset-Minutes", out var raw) &&
            int.TryParse(raw.FirstOrDefault(), out var mins))
        {
            return TimeSpan.FromMinutes(Math.Clamp(mins, -840, 840));
        }
        return TimeSpan.Zero;
    }

    [HttpGet("dashboard")]
    public async Task<ActionResult<DashboardSummaryDto>> GetDashboard()
    {
        var now = DateTime.UtcNow;
        var tz = GetClientTzOffset();
        var today = now.Add(tz).Date;
        var weekStart = GetStartOfWeek(today);

        var settings = await _db.UserSettings.AsNoTracking().FirstOrDefaultAsync() ?? new UserSettings();
        var topics = await _intelligence.GetTopicSummariesAsync(includeArchived: false);
        var weakTopics = await _intelligence.GetWeakTopicsAsync();

        var allSessions = await _db.StudySessions
            .AsNoTracking()
            .Include(s => s.Technology)
            .Include(s => s.Project)
            .Include(s => s.SessionTopics).ThenInclude(st => st.Topic)!.ThenInclude(t => t.Technology)
            .OrderByDescending(s => s.StartTimeUtc)
            .ToListAsync();

        var todayMins = allSessions.Where(s => s.StartTimeUtc.Add(tz).Date == today).Sum(s => s.DurationMinutes);
        var weekMins = allSessions.Where(s => s.StartTimeUtc.Add(tz).Date >= weekStart).Sum(s => s.DurationMinutes);
        var totalMins = allSessions.Sum(s => s.DurationMinutes);
        var avgFocus = allSessions.Count > 0 ? Math.Round(allSessions.Average(s => s.FocusRating), 1) : 0;
        var (currentStreak, longestStreak) = CalculateStreaks(allSessions.Select(s => s.StartTimeUtc.Add(tz).Date), today);

        var activePath = await _db.LearningPaths
            .AsNoTracking()
            .Include(p => p.PathTopics)
            .OrderByDescending(p => p.IsActive)
            .FirstOrDefaultAsync();

        var topicById = topics.ToDictionary(t => t.Id);
        double activePathPct = 0;
        TopicSummaryDto? nextRecommended = null;

        if (activePath != null)
        {
            var pathTopics = activePath.PathTopics
                .OrderBy(pt => pt.OrderIndex)
                .Select(pt => topicById.TryGetValue(pt.TopicId, out var ts) ? ts : null)
                .Where(ts => ts != null)
                .Cast<TopicSummaryDto>()
                .ToList();

            if (pathTopics.Count > 0)
            {
                activePathPct = Math.Round(pathTopics.Count(t => t.Status == TopicStatus.Mastered) * 100.0 / pathTopics.Count, 1);
                nextRecommended = pathTopics.FirstOrDefault(t => t.Status == TopicStatus.HaveProblems || t.Status == TopicStatus.RevisionDue || t.Status == TopicStatus.NeedsPractice)
                    ?? pathTopics.FirstOrDefault(t => t.Status == TopicStatus.Learning)
                    ?? pathTopics.FirstOrDefault(t => t.Status == TopicStatus.NotStarted);
            }
        }
        nextRecommended ??= topics.FirstOrDefault(t => t.Status == TopicStatus.HaveProblems)
            ?? topics.FirstOrDefault(t => t.Status == TopicStatus.Learning)
            ?? topics.FirstOrDefault(t => t.Status == TopicStatus.NotStarted);

        var revSchedules = await _db.RevisionSchedules
            .AsNoTracking()
            .Where(r => !r.IsPaused && !r.Topic!.IsArchived)
            .Include(r => r.Topic)!.ThenInclude(t => t.Technology)
            .Include(r => r.Topic)!.ThenInclude(t => t.Sector)
            .Include(r => r.Topic)!.ThenInclude(t => t.JournalEntries)
            .OrderBy(r => r.NextRevisionDueUtc)
            .ToListAsync();

        var mappedRevs = revSchedules.Select(r => SpacedRepetitionService.MapSchedule(r, r.Topic!, now)).ToList();
        var overdueCount = mappedRevs.Count(r => r.IsOverdue);
        var dueTodayOrOverdueCount = mappedRevs.Count(r => r.IsOverdue || r.IsDueToday);

        var recentJournals = await _db.JournalEntries
            .AsNoTracking()
            .Include(j => j.Topic)!.ThenInclude(t => t.Technology)
            .Include(j => j.Topic)!.ThenInclude(t => t.Sector)
            .Include(j => j.Versions)
            .OrderByDescending(j => j.UpdatedAtUtc)
            .Take(4)
            .ToListAsync();

        var projects = await _db.Projects
            .AsNoTracking()
            .Include(p => p.Tasks)
            .Include(p => p.StudySessions)
            .Include(p => p.ProjectTopics).ThenInclude(pt => pt.Topic)!.ThenInclude(t => t.Technology)
            .Include(p => p.ProjectTopics).ThenInclude(pt => pt.Topic)!.ThenInclude(t => t.Sector)
            .OrderByDescending(p => p.UpdatedAtUtc)
            .ToListAsync();

        var mappedProjects = projects.Select(ProjectsController.MapProject).ToList();
        var pendingTasks = mappedProjects
            .Where(p => p.Status != ProjectStatus.Completed)
            .SelectMany(p => p.Tasks)
            .Where(t => t.KanbanStatus != KanbanTaskStatus.Done)
            .OrderBy(t => t.DeadlineUtc ?? DateTime.MaxValue)
            .ThenByDescending(t => t.Priority)
            .Take(6)
            .ToList();

        var sectors = await _db.Sectors.AsNoTracking().OrderBy(s => s.DisplayOrder).ToListAsync();
        var sectorProgress = sectors.Select(sec =>
        {
            var st = topics.Where(t => t.SectorId == sec.Id).ToList();
            var tot = st.Count;
            var mast = st.Count(t => t.Status == TopicStatus.Mastered);
            var learn = st.Count(t => t.Status != TopicStatus.NotStarted && t.Status != TopicStatus.Mastered);
            return new SectorProgressItemDto(
                sec.Id,
                sec.Name,
                sec.ColorHex,
                tot,
                mast,
                learn,
                st.Sum(t => t.ActualStudyMinutes),
                tot == 0 ? 0 : Math.Round(mast * 100.0 / tot, 1)
            );
        }).ToList();

        var totalTopics = topics.Count;
        var masteredTopics = topics.Count(t => t.Status == TopicStatus.Mastered);
        var masteryDist = BuildMasteryDistribution(topics);

        var last14 = Enumerable.Range(0, 14)
            .Select(offset => today.AddDays(-13 + offset))
            .Select(d =>
            {
                var daySessions = allSessions.Where(s => s.StartTimeUtc.Add(tz).Date == d).ToList();
                return new DailyStudyPointDto(
                    d.ToString("yyyy-MM-dd"),
                    daySessions.Sum(x => x.DurationMinutes),
                    daySessions.Count,
                    daySessions.Count == 0 ? 0 : Math.Round(daySessions.Average(x => x.FocusRating), 1));
            })
            .ToList();

        var liveTimer = await _timer.GetLiveStateAsync();
        var hasDemo = await _dataManagement.HasDemoDataAsync();

        return Ok(new DashboardSummaryDto(
            todayMins,
            weekMins,
            totalMins,
            settings.DailyStudyTargetMinutes,
            settings.WeeklyStudyTargetMinutes,
            currentStreak,
            longestStreak,
            avgFocus,
            hasDemo,
            activePath?.Id,
            activePath?.Name,
            activePathPct,
            totalTopics == 0 ? 0 : Math.Round(masteredTopics * 100.0 / totalTopics, 1),
            totalTopics,
            masteredTopics,
            topics.Count(t => t.Status == TopicStatus.Learning),
            topics.Count(t => t.Status == TopicStatus.NeedsPractice || t.Status == TopicStatus.HaveProblems),
            dueTodayOrOverdueCount,
            overdueCount,
            topics.Count(t => t.AppliedProjectCount > 0),
            nextRecommended,
            topics.Where(t => t.Status == TopicStatus.Learning).Take(5).ToList(),
            topics.Where(t => t.Status == TopicStatus.Mastered).OrderByDescending(t => t.CompletedAtUtc ?? t.CreatedAtUtc).Take(5).ToList(),
            topics.Where(t => t.Status == TopicStatus.HaveProblems || t.Status == TopicStatus.NeedsPractice || t.Evidence.GapWarnings.Count > 0).Take(5).ToList(),
            mappedRevs.Take(6).ToList(),
            weakTopics.Take(5).ToList(),
            allSessions.Take(5).Select(StudyTimerService.MapSession).ToList(),
            recentJournals.Select(JournalController.MapJournalEntry).ToList(),
            mappedProjects.Where(p => p.Status != ProjectStatus.Completed).Take(3).ToList(),
            pendingTasks,
            sectorProgress,
            masteryDist,
            last14,
            liveTimer
        ));
    }

    [HttpGet("analytics")]
    public async Task<ActionResult<AnalyticsOverviewDto>> GetAnalytics()
    {
        var tz = GetClientTzOffset();
        var today = DateTime.UtcNow.Add(tz).Date;

        var topics = await _intelligence.GetTopicSummariesAsync(includeArchived: false);
        var weakTopics = await _intelligence.GetWeakTopicsAsync();

        var sessions = await _db.StudySessions
            .AsNoTracking()
            .Include(s => s.Technology)!.ThenInclude(t => t.Sector)
            .Include(s => s.SessionTopics).ThenInclude(st => st.Topic)!.ThenInclude(t => t.Technology)
            .OrderBy(s => s.StartTimeUtc)
            .ToListAsync();

        var totalMins = sessions.Sum(s => s.DurationMinutes);
        var last7Mins = sessions.Where(s => s.StartTimeUtc.Add(tz).Date >= today.AddDays(-6)).Sum(s => s.DurationMinutes);
        var last30Sessions = sessions.Where(s => s.StartTimeUtc.Add(tz).Date >= today.AddDays(-29)).ToList();
        var last30Mins = last30Sessions.Sum(s => s.DurationMinutes);
        var studyDays30 = last30Sessions.Select(s => s.StartTimeUtc.Add(tz).Date).Distinct().Count();
        var (currentStreak, longestStreak) = CalculateStreaks(sessions.Select(s => s.StartTimeUtc.Add(tz).Date), today);

        var practices = await _db.PracticeRecords.AsNoTracking().ToListAsync();
        var revisions = await _db.RevisionRecords.AsNoTracking().ToListAsync();
        var projects = await _db.Projects.AsNoTracking().Include(p => p.Tasks).ToListAsync();

        var daily30 = Enumerable.Range(0, 30)
            .Select(i => today.AddDays(-29 + i))
            .Select(d =>
            {
                var ds = sessions.Where(s => s.StartTimeUtc.Add(tz).Date == d).ToList();
                return new DailyStudyPointDto(
                    d.ToString("yyyy-MM-dd"),
                    ds.Sum(x => x.DurationMinutes),
                    ds.Count,
                    ds.Count == 0 ? 0 : Math.Round(ds.Average(x => x.FocusRating), 1));
            })
            .ToList();

        var weekAnchor = GetStartOfWeek(today);
        var weekly12 = Enumerable.Range(0, 12)
            .Select(i => weekAnchor.AddDays((-11 + i) * 7))
            .Select(ws =>
            {
                var we = ws.AddDays(7);
                var wsList = sessions.Where(s => s.StartTimeUtc.Add(tz).Date >= ws && s.StartTimeUtc.Add(tz).Date < we).ToList();
                return new DailyStudyPointDto(
                    ws.ToString("MMM dd", CultureInfo.InvariantCulture),
                    wsList.Sum(x => x.DurationMinutes),
                    wsList.Count,
                    wsList.Count == 0 ? 0 : Math.Round(wsList.Average(x => x.FocusRating), 1));
            })
            .ToList();

        var monthAnchor = new DateTime(today.Year, today.Month, 1);
        var monthly6 = Enumerable.Range(0, 6)
            .Select(i => monthAnchor.AddMonths(-5 + i))
            .Select(ms =>
            {
                var me = ms.AddMonths(1);
                var msList = sessions.Where(s => s.StartTimeUtc.Add(tz).Date >= ms && s.StartTimeUtc.Add(tz).Date < me).ToList();
                return new DailyStudyPointDto(
                    ms.ToString("yyyy-MM"),
                    msList.Sum(x => x.DurationMinutes),
                    msList.Count,
                    msList.Count == 0 ? 0 : Math.Round(msList.Average(x => x.FocusRating), 1));
            })
            .ToList();

        var techs = await _db.Technologies.AsNoTracking().Include(t => t.Sector).ToListAsync();
        var timeByTech = techs.Select(tech =>
        {
            var techTopics = topics.Where(t => t.TechnologyId == tech.Id).ToList();
            var mins = techTopics.Sum(t => t.ActualStudyMinutes);
            var directMins = sessions.Where(s => s.TechnologyId == tech.Id && s.SessionTopics.Count == 0).Sum(s => s.DurationMinutes);
            return new TechStudyItemDto(
                tech.Id,
                tech.Name,
                tech.Sector?.Name ?? "General",
                tech.ColorHex,
                mins + directMins,
                techTopics.Count,
                techTopics.Count(t => t.Status == TopicStatus.Mastered)
            );
        })
        .Where(x => x.Minutes > 0 || x.TopicCount > 0)
        .OrderByDescending(x => x.Minutes)
        .ToList();

        var topTopics = topics
            .Where(t => t.ActualStudyMinutes > 0)
            .OrderByDescending(t => t.ActualStudyMinutes)
            .Take(12)
            .Select(t => new TopicStudyBreakdownDto(t.Id, t.Name, t.TechnologyName, t.Status.ToString(), t.ActualStudyMinutes))
            .ToList();

        var bySessionType = sessions
            .GroupBy(s => s.SessionType.ToString())
            .Select(g => new SessionTypeBreakdownDto(g.Key, g.Sum(x => x.DurationMinutes), g.Count()))
            .OrderByDescending(x => x.Minutes)
            .ToList();

        var sectors = await _db.Sectors.AsNoTracking().OrderBy(s => s.DisplayOrder).ToListAsync();
        var sectorCoverage = sectors.Select(sec =>
        {
            var st = topics.Where(t => t.SectorId == sec.Id).ToList();
            var tot = st.Count;
            var exp = st.Count(t => t.Status != TopicStatus.NotStarted);
            var mast = st.Count(t => t.Status == TopicStatus.Mastered);
            var app = st.Count(t => t.AppliedProjectCount > 0);
            return new SectorCoverageDto(
                sec.Id, sec.Name, sec.ColorHex, tot, exp, mast, app,
                tot == 0 ? 0 : Math.Round(exp * 100.0 / tot, 1),
                tot == 0 ? 0 : Math.Round(mast * 100.0 / tot, 1));
        }).ToList();

        // 53-week (full 12-month) Codeforces/GitHub-style calendar heatmap
        var sessionByDay = sessions
            .GroupBy(s => s.StartTimeUtc.Add(tz).Date)
            .ToDictionary(g => g.Key, g => (Minutes: g.Sum(x => x.DurationMinutes), Count: g.Count()));

        var heatmapStart = GetStartOfWeek(today.AddDays(-364));
        var totalHeatmapDays = (int)(today - heatmapStart).TotalDays + 1;
        var heatmap = Enumerable.Range(0, totalHeatmapDays)
            .Select(i => heatmapStart.AddDays(i))
            .Select(d =>
            {
                var (mins, cnt) = sessionByDay.TryGetValue(d, out var val) ? val : (0, 0);
                var level = mins == 0 ? 0 : mins < 30 ? 1 : mins < 60 ? 2 : mins < 120 ? 3 : 4;
                return new HeatmapDayDto(d.ToString("yyyy-MM-dd"), mins, level, cnt);
            })
            .ToList();

        var goals = await BuildGoalDtosAsync(today, tz, sessions, topics);
        var milestones = await BuildMilestoneDtosAsync(totalMins, topics);

        var totalTopics = topics.Count;
        var exploredTopics = topics.Count(t => t.Status != TopicStatus.NotStarted);

        return Ok(new AnalyticsOverviewDto(
            totalMins,
            last7Mins,
            last30Mins,
            sessions.Count,
            sessions.Count == 0 ? 0 : Math.Round((double)totalMins / sessions.Count, 1),
            sessions.Count == 0 ? 0 : Math.Round(sessions.Average(s => s.FocusRating), 1),
            currentStreak,
            longestStreak,
            studyDays30,
            Math.Round(studyDays30 * 100.0 / 30.0, 1),
            totalTopics,
            topics.Count(t => t.Status == TopicStatus.Mastered),
            topics.Count(t => t.AppliedProjectCount > 0),
            totalTopics == 0 ? 0 : Math.Round(exploredTopics * 100.0 / totalTopics, 1),
            practices.Count == 0 ? 0 : Math.Round(practices.Average(p => p.SelfRating), 1),
            revisions.Count == 0 ? 0 : Math.Round(revisions.Average(r => r.RecallQuality), 1),
            projects.Count(p => p.Status == ProjectStatus.Completed),
            projects.Count(p => p.Status == ProjectStatus.InProgress || p.Status == ProjectStatus.Planned),
            projects.SelectMany(p => p.Tasks).Count(t => t.KanbanStatus != KanbanTaskStatus.Done),
            sessions.Where(s => s.ProjectId.HasValue).Sum(s => s.DurationMinutes),
            daily30,
            weekly12,
            monthly6,
            timeByTech,
            topTopics,
            bySessionType,
            BuildMasteryDistribution(topics),
            sectorCoverage,
            heatmap,
            weakTopics,
            goals,
            milestones
        ));
    }

    [HttpGet("analytics/daily")]
    public async Task<ActionResult<DailyAnalyticsBreakdownDto>> GetDailyAnalytics([FromQuery] string? date = null)
    {
        var tz = GetClientTzOffset();
        var today = DateTime.UtcNow.Add(tz).Date;
        var targetDate = today;
        if (!string.IsNullOrWhiteSpace(date) && DateTime.TryParseExact(date.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
        {
            targetDate = parsed.Date;
        }

        var settings = await _db.UserSettings.AsNoTracking().FirstOrDefaultAsync() ?? new UserSettings();
        var topics = await _intelligence.GetTopicSummariesAsync(includeArchived: false);
        var topicById = topics.ToDictionary(t => t.Id);

        var allSessions = await _db.StudySessions
            .AsNoTracking()
            .Include(s => s.Technology)
            .Include(s => s.Project)
            .Include(s => s.SessionTopics).ThenInclude(st => st.Topic)!.ThenInclude(t => t.Technology)
            .OrderByDescending(s => s.StartTimeUtc)
            .ToListAsync();

        var daySessions = allSessions.Where(s => s.StartTimeUtc.Add(tz).Date == targetDate).ToList();
        var totalDayMins = daySessions.Sum(s => s.DurationMinutes);
        var avgFocus = daySessions.Count == 0 ? 0 : Math.Round(daySessions.Average(s => s.FocusRating), 1);

        // Group topic allocations + untagged activity sessions, ordered DESCENDING by time spent!
        var topicBuckets = new Dictionary<string, (int? TopicId, string Title, string Cat, string Color, string? Status, int Mins, int Count, string Notes)>();

        foreach (var sess in daySessions)
        {
            if (sess.SessionTopics.Count > 0)
            {
                foreach (var st in sess.SessionTopics)
                {
                    var key = $"topic-{st.TopicId}";
                    var alloc = st.AllocatedMinutes > 0
                        ? st.AllocatedMinutes
                        : Math.Max(1, sess.DurationMinutes / sess.SessionTopics.Count);

                    topicById.TryGetValue(st.TopicId, out var tSum);
                    var title = tSum?.Name ?? st.Topic?.Name ?? $"Topic #{st.TopicId}";
                    var cat = tSum?.TechnologyName ?? st.Topic?.Technology?.Name ?? "Topic";
                    var clr = tSum?.SectorColor ?? "#5df0a8";
                    var stLabel = tSum?.Status.ToString() ?? st.Topic?.Status.ToString();

                    if (topicBuckets.TryGetValue(key, out var existing))
                    {
                        var note = string.IsNullOrWhiteSpace(existing.Notes) ? sess.Notes : existing.Notes;
                        topicBuckets[key] = (st.TopicId, title, cat, clr, stLabel, existing.Mins + alloc, existing.Count + 1, note);
                    }
                    else
                    {
                        topicBuckets[key] = (st.TopicId, title, cat, clr, stLabel, alloc, 1, sess.Notes);
                    }
                }
            }
            else
            {
                var firstLineNote = (sess.Notes ?? "").Split('\n', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault()?.Trim();
                var actTitle = !string.IsNullOrWhiteSpace(firstLineNote)
                    ? (firstLineNote.Length > 70 ? firstLineNote[..70] + "…" : firstLineNote)
                    : sess.Project?.Name
                        ?? (sess.Technology != null ? $"{sess.Technology.Name} ({sess.SessionType})" : $"{sess.SessionType} Activity");
                var cat = sess.Project != null
                    ? $"Project · {sess.SessionType}"
                    : sess.Technology != null
                        ? sess.Technology.Name
                        : sess.SessionType.ToString();
                var key = $"act-{actTitle.ToLowerInvariant()}";

                if (topicBuckets.TryGetValue(key, out var existing))
                {
                    topicBuckets[key] = (null, actTitle, cat, "#38bdf8", null, existing.Mins + sess.DurationMinutes, existing.Count + 1, existing.Notes);
                }
                else
                {
                    topicBuckets[key] = (null, actTitle, cat, "#38bdf8", null, sess.DurationMinutes, 1, sess.Outcome);
                }
            }
        }

        var totalBucketMins = Math.Max(1, topicBuckets.Values.Sum(v => v.Mins));
        var orderedItems = topicBuckets.Values
            .OrderByDescending(v => v.Mins)
            .ThenBy(v => v.Title)
            .Select(v => new DailyTopicTimeItemDto(
                v.TopicId,
                v.Title,
                v.Cat,
                v.Color,
                v.Status,
                v.Mins,
                Math.Round(v.Mins * 100.0 / totalBucketMins, 1),
                v.Count,
                v.Notes ?? string.Empty
            ))
            .ToList();

        // Build actionable user insights (Peak Focus Window, Focus Efficiency, Monthly Consistency, Neglected High/Critical Topics)
        var windows = new (string Label, int StartHour, int EndHour)[]
        {
            ("Early Morning (05:00–09:00)", 5, 9),
            ("Morning Deep Work (09:00–13:00)", 9, 13),
            ("Afternoon Block (13:00–17:00)", 13, 17),
            ("Evening Session (17:00–21:00)", 17, 21),
            ("Night Owl (21:00–05:00)", 21, 29)
        };

        var bestWindowLabel = "No sessions yet";
        var bestWindowMins = 0;
        var bestWeighted = -1.0;

        foreach (var w in windows)
        {
            var matching = allSessions.Where(s =>
            {
                var h = tz != TimeSpan.Zero ? s.StartTimeUtc.Add(tz).Hour : s.StartTimeUtc.ToLocalTime().Hour;
                return w.EndHour <= 24 ? (h >= w.StartHour && h < w.EndHour) : (h >= 21 || h < 5);
            }).ToList();

            if (matching.Count > 0)
            {
                var mins = matching.Sum(x => x.DurationMinutes);
                var weighted = mins * (matching.Average(x => x.FocusRating) / 5.0);
                if (weighted > bestWeighted)
                {
                    bestWeighted = weighted;
                    bestWindowLabel = w.Label;
                    bestWindowMins = mins;
                }
            }
        }

        var monthStart = new DateTime(today.Year, today.Month, 1);
        var activeDaysMonth = allSessions
            .Where(s => s.StartTimeUtc.Add(tz).Date >= monthStart && s.StartTimeUtc.Add(tz).Date <= today)
            .Select(s => s.StartTimeUtc.Add(tz).Date)
            .Distinct()
            .Count();
        var elapsedMonthDays = today.Day;

        var globalAvgFocus = allSessions.Count == 0 ? 0 : allSessions.Average(s => s.FocusRating);
        var monthConsistencyRatio = elapsedMonthDays == 0 ? 0 : Math.Min(1.0, activeDaysMonth / (double)Math.Max(1, elapsedMonthDays * 0.7));
        var efficiencyScore = allSessions.Count == 0
            ? 0
            : Math.Round(((globalAvgFocus / 5.0) * 65.0) + (monthConsistencyRatio * 35.0), 1);

        var lastStudiedByTopic = allSessions
            .SelectMany(s => s.SessionTopics.Select(st => (st.TopicId, Date: s.StartTimeUtc.Add(tz).Date)))
            .GroupBy(x => x.TopicId)
            .ToDictionary(g => g.Key, g => g.Max(x => x.Date));

        var neglected = topics
            .Where(t => t.Status != TopicStatus.Mastered && (t.Status == TopicStatus.HaveProblems || t.Priority == PriorityLevel.Critical || t.Priority == PriorityLevel.High))
            .Select(t =>
            {
                var hasDate = lastStudiedByTopic.TryGetValue(t.Id, out var lastDate);
                var daysSince = hasDate ? (int)(today - lastDate).TotalDays : 99;
                return (Topic: t, DaysSince: daysSince);
            })
            .Where(x => x.Topic.Status == TopicStatus.HaveProblems || x.DaysSince >= 10)
            .OrderByDescending(x => x.Topic.Status == TopicStatus.HaveProblems ? 1 : 0)
            .ThenByDescending(x => x.Topic.Priority)
            .ThenByDescending(x => x.DaysSince)
            .Take(5)
            .Select(x => new NeglectedPriorityTopicDto(
                x.Topic.Id,
                x.Topic.Name,
                x.Topic.TechnologyName,
                x.Topic.Priority.ToString(),
                x.Topic.Status.ToString(),
                x.DaysSince
            ))
            .ToList();

        var insights = new AnalyticsInsightsDto(
            bestWindowLabel,
            bestWindowMins,
            efficiencyScore,
            activeDaysMonth,
            elapsedMonthDays,
            neglected
        );

        var targetPct = settings.DailyStudyTargetMinutes <= 0
            ? 0
            : Math.Min(100, Math.Round(totalDayMins * 100.0 / settings.DailyStudyTargetMinutes, 1));

        return Ok(new DailyAnalyticsBreakdownDto(
            targetDate.ToString("yyyy-MM-dd"),
            totalDayMins,
            settings.DailyStudyTargetMinutes,
            targetPct,
            daySessions.Count,
            avgFocus,
            orderedItems,
            daySessions.Select(StudyTimerService.MapSession).ToList(),
            insights
        ));
    }

    // ==================== GOALS CRUD ====================

    [HttpGet("goals")]
    public async Task<ActionResult<List<LearningGoalDto>>> GetGoals()
    {
        var tz = GetClientTzOffset();
        var today = DateTime.UtcNow.Add(tz).Date;
        var sessions = await _db.StudySessions.AsNoTracking().ToListAsync();
        var topics = await _intelligence.GetTopicSummariesAsync(includeArchived: false);
        return Ok(await BuildGoalDtosAsync(today, tz, sessions, topics));
    }

    [HttpPost("goals")]
    public async Task<ActionResult<LearningGoalDto>> CreateGoal([FromBody] UpsertGoalRequest request)
    {
        var g = new LearningGoal
        {
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            PeriodOrCategory = request.PeriodOrCategory,
            TargetValue = request.TargetValue,
            CurrentCustomValue = request.CurrentCustomValue,
            Unit = request.Unit.Trim(),
            DeadlineUtc = request.DeadlineUtc,
            IsCompleted = request.IsCompleted,
            CompletedAtUtc = request.IsCompleted ? DateTime.UtcNow : null,
            IsDemo = false
        };
        _db.LearningGoals.Add(g);
        await _db.SaveChangesAsync();

        var all = await GetGoals();
        var list = (all.Result as OkObjectResult)?.Value as List<LearningGoalDto>;
        return Created($"api/goals/{g.Id}", list!.First(x => x.Id == g.Id));
    }

    [HttpPut("goals/{id:int}")]
    public async Task<ActionResult<LearningGoalDto>> UpdateGoal(int id, [FromBody] UpsertGoalRequest request)
    {
        var g = await _db.LearningGoals.FindAsync(id)
            ?? throw new KeyNotFoundException($"Goal {id} was not found.");

        g.Title = request.Title.Trim();
        g.Description = request.Description.Trim();
        g.PeriodOrCategory = request.PeriodOrCategory;
        g.TargetValue = request.TargetValue;
        g.CurrentCustomValue = request.CurrentCustomValue;
        g.Unit = request.Unit.Trim();
        g.DeadlineUtc = request.DeadlineUtc;
        g.IsCompleted = request.IsCompleted;
        g.CompletedAtUtc = request.IsCompleted ? (g.CompletedAtUtc ?? DateTime.UtcNow) : null;
        g.IsDemo = false;
        await _db.SaveChangesAsync();

        var all = await GetGoals();
        var list = (all.Result as OkObjectResult)?.Value as List<LearningGoalDto>;
        return Ok(list!.First(x => x.Id == id));
    }

    [HttpDelete("goals/{id:int}")]
    public async Task<IActionResult> DeleteGoal(int id)
    {
        var g = await _db.LearningGoals.FindAsync(id)
            ?? throw new KeyNotFoundException($"Goal {id} was not found.");
        _db.LearningGoals.Remove(g);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private async Task<List<LearningGoalDto>> BuildGoalDtosAsync(
        DateTime localToday,
        TimeSpan tz,
        List<StudySession> sessions,
        List<TopicSummaryDto> topics)
    {
        var weekStart = GetStartOfWeek(localToday);
        var monthStart = new DateTime(localToday.Year, localToday.Month, 1);

        var todayMins = sessions.Where(s => s.StartTimeUtc.Add(tz).Date == localToday).Sum(s => s.DurationMinutes);
        var weekMins = sessions.Where(s => s.StartTimeUtc.Add(tz).Date >= weekStart).Sum(s => s.DurationMinutes);
        var monthMins = sessions.Where(s => s.StartTimeUtc.Add(tz).Date >= monthStart).Sum(s => s.DurationMinutes);
        var masteredCount = topics.Count(t => t.Status == TopicStatus.Mastered);

        var goals = await _db.LearningGoals.AsNoTracking().OrderBy(g => g.Id).ToListAsync();
        return goals.Select(g =>
        {
            var current = g.PeriodOrCategory switch
            {
                GoalCategory.DailyStudyMinutes => todayMins,
                GoalCategory.WeeklyStudyMinutes => weekMins,
                GoalCategory.MonthlyStudyMinutes => monthMins,
                GoalCategory.TopicCompletion => masteredCount,
                _ => g.CurrentCustomValue
            };
            var pct = g.TargetValue <= 0 ? 0 : Math.Min(100, Math.Round(current * 100.0 / g.TargetValue, 1));
            var done = g.IsCompleted || current >= g.TargetValue;
            return new LearningGoalDto(
                g.Id, g.Title, g.Description, g.PeriodOrCategory,
                g.TargetValue, current, g.Unit, pct, g.DeadlineUtc, done, g.IsDemo);
        }).ToList();
    }

    private async Task<List<MilestoneDto>> BuildMilestoneDtosAsync(int totalStudyMins, List<TopicSummaryDto> topics)
    {
        var mastered = topics.Count(t => t.Status == TopicStatus.Mastered);
        var applied = topics.Count(t => t.AppliedProjectCount > 0);
        var journalCount = await _db.JournalEntries.CountAsync();

        var milestones = await _db.Milestones.AsNoTracking().OrderBy(m => m.Id).ToListAsync();
        return milestones.Select(m =>
        {
            var progress = m.Category switch
            {
                "Mastery" => mastered,
                "StudyTime" => totalStudyMins,
                "Journal" => journalCount,
                "Project" => applied,
                _ => 0
            };
            var achieved = m.AchievedAtUtc.HasValue || progress >= m.TargetThreshold;
            return new MilestoneDto(
                m.Id, m.Title, m.Description, m.Category, m.TargetThreshold, progress, achieved, m.AchievedAtUtc);
        }).ToList();
    }

    private static List<MasteryDistributionItemDto> BuildMasteryDistribution(List<TopicSummaryDto> topics)
    {
        var total = topics.Count;
        var statuses = Enum.GetValues<TopicStatus>();
        return statuses.Select(st =>
        {
            var cnt = topics.Count(t => t.Status == st);
            return new MasteryDistributionItemDto(
                st.ToString(),
                cnt,
                total == 0 ? 0 : Math.Round(cnt * 100.0 / total, 1));
        }).ToList();
    }

    private static DateTime GetStartOfWeek(DateTime date)
    {
        var diff = (7 + (date.DayOfWeek - DayOfWeek.Monday)) % 7;
        return date.AddDays(-diff).Date;
    }

    private static (int CurrentStreak, int LongestStreak) CalculateStreaks(IEnumerable<DateTime> sessionDates, DateTime? referenceToday = null)
    {
        var dates = sessionDates.Select(d => d.Date).Distinct().OrderBy(d => d).ToList();
        if (dates.Count == 0) return (0, 0);

        var longest = 1;
        var run = 1;
        for (var i = 1; i < dates.Count; i++)
        {
            if ((dates[i] - dates[i - 1]).Days == 1)
            {
                run++;
                if (run > longest) longest = run;
            }
            else
            {
                run = 1;
            }
        }

        var today = (referenceToday ?? DateTime.UtcNow).Date;
        var dateSet = dates.ToHashSet();
        var cursor = dateSet.Contains(today) ? today : dateSet.Contains(today.AddDays(-1)) ? today.AddDays(-1) : DateTime.MinValue;
        var current = 0;
        if (cursor != DateTime.MinValue)
        {
            while (dateSet.Contains(cursor))
            {
                current++;
                cursor = cursor.AddDays(-1);
            }
        }

        return (current, longest);
    }
}
