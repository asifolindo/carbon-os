using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Services;

public class StudyTimerService
{
    private readonly CarbonDbContext _db;
    private readonly ChangelogService _changelog;

    public StudyTimerService(CarbonDbContext db, ChangelogService changelog)
    {
        _db = db;
        _changelog = changelog;
    }

    private async Task<ActiveTimerState> GetOrCreateRowAsync()
    {
        var row = await _db.ActiveTimerStates.FirstOrDefaultAsync();
        if (row != null)
        {
            return row;
        }

        row = new ActiveTimerState
        {
            Mode = TimerMode.Pomodoro,
            Status = TimerRunStatus.Idle,
            TargetDurationSeconds = 25 * 60
        };
        _db.ActiveTimerStates.Add(row);
        await _db.SaveChangesAsync();
        return row;
    }

    public async Task<ActiveTimerStateDto> GetLiveStateAsync(DateTime? nowOverrideUtc = null)
    {
        var row = await GetOrCreateRowAsync();
        return MapLiveState(row, nowOverrideUtc ?? DateTime.UtcNow);
    }

    public static ActiveTimerStateDto MapLiveState(ActiveTimerState row, DateTime nowUtc)
    {
        var elapsedStudy = row.AccumulatedStudySeconds;
        var elapsedBreak = row.AccumulatedBreakSeconds;

        if (row.Status == TimerRunStatus.Running && row.LastResumedAtUtc.HasValue)
        {
            var delta = Math.Max(0, (int)Math.Floor((nowUtc - row.LastResumedAtUtc.Value).TotalSeconds));
            elapsedStudy += delta;
        }
        else if (row.Status == TimerRunStatus.BreakRunning && row.LastResumedAtUtc.HasValue)
        {
            var delta = Math.Max(0, (int)Math.Floor((nowUtc - row.LastResumedAtUtc.Value).TotalSeconds));
            elapsedBreak += delta;
        }

        // Never count past the target duration in Countdown or Pomodoro phases
        if (row.Mode != TimerMode.Stopwatch)
        {
            if (!row.IsOnBreak)
            {
                elapsedStudy = Math.Min(elapsedStudy, row.TargetDurationSeconds);
            }
            else
            {
                elapsedBreak = Math.Min(elapsedBreak, row.TargetDurationSeconds);
            }
        }

        var phaseElapsed = row.IsOnBreak ? elapsedBreak : elapsedStudy;
        var remaining = row.Mode == TimerMode.Stopwatch
            ? 0
            : Math.Max(0, row.TargetDurationSeconds - phaseElapsed);

        List<int> topicIds;
        try
        {
            topicIds = JsonSerializer.Deserialize<List<int>>(row.SelectedTopicIdsJson) ?? new List<int>();
        }
        catch
        {
            topicIds = new List<int>();
        }

        return new ActiveTimerStateDto(
            row.Mode,
            row.Status,
            row.StartedAtUtc,
            row.LastResumedAtUtc,
            elapsedStudy,
            elapsedBreak,
            row.TargetDurationSeconds,
            remaining,
            row.PomodoroWorkMinutes,
            row.ShortBreakMinutes,
            row.LongBreakMinutes,
            row.CyclesBeforeLongBreak,
            row.CurrentCycle,
            row.IsOnBreak,
            row.SessionType,
            row.TechnologyId,
            row.ProjectId,
            topicIds,
            row.DraftNotes,
            row.DraftOutcome,
            row.FocusRating,
            nowUtc
        );
    }

    public async Task<ActiveTimerStateDto> StartAsync(StartTimerRequest request, DateTime? nowOverrideUtc = null)
    {
        var now = nowOverrideUtc ?? DateTime.UtcNow;
        var row = await GetOrCreateRowAsync();

        if (row.Status != TimerRunStatus.Idle)
        {
            throw new InvalidOperationException("An active study timer session is already in progress. Pause, stop, or discard it before starting a new session.");
        }

        var targetMins = request.Mode == TimerMode.Pomodoro
            ? Math.Clamp(request.PomodoroWorkMinutes, 1, 240)
            : Math.Clamp(request.TargetDurationMinutes, 1, 480);

        row.Mode = request.Mode;
        row.Status = TimerRunStatus.Running;
        row.StartedAtUtc = now;
        row.LastResumedAtUtc = now;
        row.AccumulatedStudySeconds = 0;
        row.AccumulatedBreakSeconds = 0;
        row.TargetDurationSeconds = targetMins * 60;
        row.PomodoroWorkMinutes = Math.Clamp(request.PomodoroWorkMinutes, 1, 240);
        row.ShortBreakMinutes = Math.Clamp(request.ShortBreakMinutes, 1, 120);
        row.LongBreakMinutes = Math.Clamp(request.LongBreakMinutes, 1, 180);
        row.CyclesBeforeLongBreak = Math.Clamp(request.CyclesBeforeLongBreak, 1, 12);
        row.CurrentCycle = 1;
        row.IsOnBreak = false;
        row.SessionType = request.SessionType;
        row.TechnologyId = request.TechnologyId;
        row.ProjectId = request.ProjectId;
        row.SelectedTopicIdsJson = JsonSerializer.Serialize(request.TopicIds.Distinct().ToList());
        row.DraftNotes = request.DraftNotes ?? string.Empty;
        row.DraftOutcome = string.Empty;
        row.FocusRating = 4;
        row.UpdatedAtUtc = now;

        await _db.SaveChangesAsync();
        return MapLiveState(row, now);
    }

    public async Task<ActiveTimerStateDto> PauseAsync(DateTime? nowOverrideUtc = null)
    {
        var now = nowOverrideUtc ?? DateTime.UtcNow;
        var row = await GetOrCreateRowAsync();

        if (row.Status == TimerRunStatus.Running && row.LastResumedAtUtc.HasValue)
        {
            var nextStudy = row.AccumulatedStudySeconds + Math.Max(0, (int)Math.Floor((now - row.LastResumedAtUtc.Value).TotalSeconds));
            row.AccumulatedStudySeconds = row.Mode == TimerMode.Stopwatch ? nextStudy : Math.Min(nextStudy, row.TargetDurationSeconds);
            row.LastResumedAtUtc = null;
            row.Status = TimerRunStatus.Paused;
            row.UpdatedAtUtc = now;
            await _db.SaveChangesAsync();
        }
        else if (row.Status == TimerRunStatus.BreakRunning && row.LastResumedAtUtc.HasValue)
        {
            var nextBreak = row.AccumulatedBreakSeconds + Math.Max(0, (int)Math.Floor((now - row.LastResumedAtUtc.Value).TotalSeconds));
            row.AccumulatedBreakSeconds = row.Mode == TimerMode.Stopwatch ? nextBreak : Math.Min(nextBreak, row.TargetDurationSeconds);
            row.LastResumedAtUtc = null;
            row.Status = TimerRunStatus.BreakPaused;
            row.UpdatedAtUtc = now;
            await _db.SaveChangesAsync();
        }

        return MapLiveState(row, now);
    }

    public async Task<ActiveTimerStateDto> ResumeAsync(DateTime? nowOverrideUtc = null)
    {
        var now = nowOverrideUtc ?? DateTime.UtcNow;
        var row = await GetOrCreateRowAsync();

        if (row.Status == TimerRunStatus.Paused)
        {
            row.Status = TimerRunStatus.Running;
            row.LastResumedAtUtc = now;
            row.UpdatedAtUtc = now;
            await _db.SaveChangesAsync();
        }
        else if (row.Status == TimerRunStatus.BreakPaused)
        {
            row.Status = TimerRunStatus.BreakRunning;
            row.LastResumedAtUtc = now;
            row.UpdatedAtUtc = now;
            await _db.SaveChangesAsync();
        }

        return MapLiveState(row, now);
    }

    public async Task<ActiveTimerStateDto> SwitchPomodoroPhaseAsync(DateTime? nowOverrideUtc = null)
    {
        var now = nowOverrideUtc ?? DateTime.UtcNow;
        var row = await GetOrCreateRowAsync();
        if (row.Status == TimerRunStatus.Idle)
        {
            throw new InvalidOperationException("Cannot switch Pomodoro phase while timer is idle.");
        }

        // Bank current elapsed time (capped to target duration for timed modes)
        if (row.Status == TimerRunStatus.Running && row.LastResumedAtUtc.HasValue)
        {
            var nextStudy = row.AccumulatedStudySeconds + Math.Max(0, (int)Math.Floor((now - row.LastResumedAtUtc.Value).TotalSeconds));
            row.AccumulatedStudySeconds = row.Mode == TimerMode.Stopwatch ? nextStudy : Math.Min(nextStudy, row.TargetDurationSeconds);
        }
        else if (row.Status == TimerRunStatus.BreakRunning && row.LastResumedAtUtc.HasValue)
        {
            var nextBreak = row.AccumulatedBreakSeconds + Math.Max(0, (int)Math.Floor((now - row.LastResumedAtUtc.Value).TotalSeconds));
            row.AccumulatedBreakSeconds = row.Mode == TimerMode.Stopwatch ? nextBreak : Math.Min(nextBreak, row.TargetDurationSeconds);
        }

        if (!row.IsOnBreak)
        {
            // Enter break
            row.IsOnBreak = true;
            var isLong = row.CurrentCycle % Math.Max(1, row.CyclesBeforeLongBreak) == 0;
            var breakMins = isLong ? row.LongBreakMinutes : row.ShortBreakMinutes;
            row.TargetDurationSeconds = row.AccumulatedBreakSeconds + (breakMins * 60);
            row.Status = TimerRunStatus.BreakRunning;
            row.LastResumedAtUtc = now;
        }
        else
        {
            // Return to work cycle
            row.IsOnBreak = false;
            row.CurrentCycle += 1;
            row.TargetDurationSeconds = row.AccumulatedStudySeconds + (row.PomodoroWorkMinutes * 60);
            row.Status = TimerRunStatus.Running;
            row.LastResumedAtUtc = now;
        }

        row.UpdatedAtUtc = now;
        await _db.SaveChangesAsync();
        return MapLiveState(row, now);
    }

    public async Task<ActiveTimerStateDto> UpdateDraftAsync(UpdateTimerDraftRequest request, DateTime? nowOverrideUtc = null)
    {
        var now = nowOverrideUtc ?? DateTime.UtcNow;
        var row = await GetOrCreateRowAsync();

        row.SessionType = request.SessionType;
        row.TechnologyId = request.TechnologyId;
        row.ProjectId = request.ProjectId;
        row.SelectedTopicIdsJson = JsonSerializer.Serialize(request.TopicIds.Distinct().ToList());
        row.DraftNotes = request.DraftNotes ?? string.Empty;
        row.DraftOutcome = request.DraftOutcome ?? string.Empty;
        row.FocusRating = Math.Clamp(request.FocusRating, 1, 5);
        row.UpdatedAtUtc = now;

        await _db.SaveChangesAsync();
        return MapLiveState(row, now);
    }

    public async Task<ActiveTimerStateDto> RestartAsync(DateTime? nowOverrideUtc = null)
    {
        var now = nowOverrideUtc ?? DateTime.UtcNow;
        var row = await GetOrCreateRowAsync();
        if (row.Status == TimerRunStatus.Idle)
        {
            return MapLiveState(row, now);
        }

        row.StartedAtUtc = now;
        row.LastResumedAtUtc = now;
        row.AccumulatedStudySeconds = 0;
        row.AccumulatedBreakSeconds = 0;
        row.IsOnBreak = false;
        row.CurrentCycle = 1;
        row.Status = TimerRunStatus.Running;
        if (row.Mode == TimerMode.Pomodoro)
        {
            row.TargetDurationSeconds = row.PomodoroWorkMinutes * 60;
        }
        row.UpdatedAtUtc = now;
        await _db.SaveChangesAsync();
        return MapLiveState(row, now);
    }

    public async Task<ActiveTimerStateDto> DiscardAsync()
    {
        var row = await GetOrCreateRowAsync();
        ResetStateRow(row);
        await _db.SaveChangesAsync();
        return MapLiveState(row, DateTime.UtcNow);
    }

    public async Task<StudySessionDto> StopAndSaveAsync(StopTimerRequest request, DateTime? nowOverrideUtc = null)
    {
        var now = nowOverrideUtc ?? DateTime.UtcNow;
        var row = await GetOrCreateRowAsync();

        if (row.Status == TimerRunStatus.Idle)
        {
            throw new InvalidOperationException("No active study timer session to stop.");
        }

        var live = MapLiveState(row, now);
        var durationMins = Math.Max(1, (int)Math.Round(live.ElapsedStudySeconds / 60.0));
        var breakMins = (int)Math.Round(live.ElapsedBreakSeconds / 60.0);
        var startUtc = row.StartedAtUtc ?? now.AddMinutes(-durationMins);

        var topicIds = request.TopicIds ?? live.SelectedTopicIds;
        var upsertReq = new UpsertStudySessionRequest
        {
            StartTimeUtc = startUtc,
            EndTimeUtc = now,
            DurationMinutes = durationMins,
            BreakMinutes = breakMins,
            TimerModeUsed = row.Mode,
            SessionType = request.SessionType ?? row.SessionType,
            TechnologyId = request.TechnologyId ?? row.TechnologyId,
            ProjectId = request.ProjectId ?? row.ProjectId,
            FocusRating = Math.Clamp(request.FocusRating, 1, 5),
            Notes = request.Notes ?? row.DraftNotes,
            Outcome = request.Outcome ?? row.DraftOutcome,
            TopicIds = topicIds
        };

        ResetStateRow(row);
        await _db.SaveChangesAsync();

        return await CreateOrUpdateSessionInternalAsync(null, upsertReq, isManual: false);
    }

    public Task<StudySessionDto> CreateManualSessionAsync(UpsertStudySessionRequest request)
        => CreateOrUpdateSessionInternalAsync(null, request, isManual: true);

    public Task<StudySessionDto> UpdateSessionAsync(int sessionId, UpsertStudySessionRequest request)
        => CreateOrUpdateSessionInternalAsync(sessionId, request, isManual: true);

    public async Task DeleteSessionAsync(int sessionId)
    {
        var session = await _db.StudySessions
            .Include(s => s.SessionTopics)
            .FirstOrDefaultAsync(s => s.Id == sessionId)
            ?? throw new KeyNotFoundException($"Study session {sessionId} was not found.");

        var affectedTopicIds = session.SessionTopics.Select(st => st.TopicId).Distinct().ToList();
        _db.StudySessions.Remove(session);
        await _db.SaveChangesAsync();

        await RecalculateTopicStudyMinutesAsync(affectedTopicIds);
    }

    private async Task<StudySessionDto> CreateOrUpdateSessionInternalAsync(
        int? existingId,
        UpsertStudySessionRequest request,
        bool isManual)
    {
        if (request.DurationMinutes < 1)
        {
            throw new ValidationException("Study session duration must be at least 1 minute.");
        }

        var distinctTopicIds = request.TopicIds.Distinct().ToList();
        var validTopics = distinctTopicIds.Count > 0
            ? await _db.Topics.Where(t => distinctTopicIds.Contains(t.Id)).ToListAsync()
            : new List<Topic>();

        var endUtc = request.EndTimeUtc ?? request.StartTimeUtc.AddMinutes(request.DurationMinutes);
        if (endUtc < request.StartTimeUtc)
        {
            endUtc = request.StartTimeUtc.AddMinutes(request.DurationMinutes);
        }

        var affectedTopicIds = new HashSet<int>(validTopics.Select(t => t.Id));
        var resolvedTechId = request.TechnologyId ?? validTopics.FirstOrDefault()?.TechnologyId;

        StudySession session;
        if (existingId.HasValue)
        {
            session = await _db.StudySessions
                .Include(s => s.SessionTopics)
                .FirstOrDefaultAsync(s => s.Id == existingId.Value)
                ?? throw new KeyNotFoundException($"Study session {existingId.Value} was not found.");

            foreach (var oldSt in session.SessionTopics)
            {
                affectedTopicIds.Add(oldSt.TopicId);
            }

            _db.SessionTopics.RemoveRange(session.SessionTopics);
            session.SessionDateUtc = request.StartTimeUtc.Date;
            session.StartTimeUtc = request.StartTimeUtc;
            session.EndTimeUtc = endUtc;
            session.DurationMinutes = request.DurationMinutes;
            session.BreakMinutes = request.BreakMinutes;
            session.TimerModeUsed = request.TimerModeUsed;
            session.SessionType = request.SessionType;
            session.TechnologyId = resolvedTechId;
            session.ProjectId = request.ProjectId;
            session.FocusRating = Math.Clamp(request.FocusRating, 1, 5);
            session.Notes = request.Notes ?? string.Empty;
            session.Outcome = request.Outcome ?? string.Empty;
            session.IsDemo = false;
        }
        else
        {
            session = new StudySession
            {
                SessionDateUtc = request.StartTimeUtc.Date,
                StartTimeUtc = request.StartTimeUtc,
                EndTimeUtc = endUtc,
                DurationMinutes = request.DurationMinutes,
                BreakMinutes = request.BreakMinutes,
                TimerModeUsed = request.TimerModeUsed,
                SessionType = request.SessionType,
                TechnologyId = resolvedTechId,
                ProjectId = request.ProjectId,
                FocusRating = Math.Clamp(request.FocusRating, 1, 5),
                Notes = request.Notes ?? string.Empty,
                Outcome = request.Outcome ?? string.Empty,
                IsManualEntry = isManual,
                IsDemo = false,
                CreatedAtUtc = DateTime.UtcNow
            };
            _db.StudySessions.Add(session);
        }

        await _db.SaveChangesAsync();

        if (validTopics.Count > 0)
        {
            var perTopic = Math.Max(1, request.DurationMinutes / validTopics.Count);
            var rem = Math.Max(0, request.DurationMinutes - (perTopic * validTopics.Count));

            for (var i = 0; i < validTopics.Count; i++)
            {
                var topic = validTopics[i];
                var alloc = perTopic + (i == 0 ? rem : 0);
                _db.SessionTopics.Add(new SessionTopic
                {
                    StudySessionId = session.Id,
                    TopicId = topic.Id,
                    AllocatedMinutes = alloc
                });

                if (topic.Status == TopicStatus.NotStarted && !topic.IsManualStatusOverride)
                {
                    topic.Status = TopicStatus.Learning;
                    topic.StartedAtUtc ??= request.StartTimeUtc;
                }
            }
            await _db.SaveChangesAsync();
        }

        await RecalculateTopicStudyMinutesAsync(affectedTopicIds);

        if (!existingId.HasValue)
        {
            var topicNames = validTopics.Count > 0
                ? string.Join(", ", validTopics.Select(t => t.Name))
                : "General Study";
            await _changelog.LogAsync(
                "StudySessionCompleted",
                $"{request.DurationMinutes}m {request.SessionType} Session",
                $"Topics: {topicNames}. Focus: {session.FocusRating}/5.",
                topicId: validTopics.FirstOrDefault()?.Id,
                projectId: session.ProjectId);
        }

        return await GetSessionByIdAsync(session.Id);
    }

    public async Task RecalculateTopicStudyMinutesAsync(IEnumerable<int> topicIds)
    {
        var ids = topicIds.Distinct().ToList();
        if (ids.Count == 0)
        {
            return;
        }

        var sums = await _db.SessionTopics
            .Where(st => ids.Contains(st.TopicId))
            .GroupBy(st => st.TopicId)
            .Select(g => new { TopicId = g.Key, TotalMinutes = g.Sum(x => x.AllocatedMinutes) })
            .ToDictionaryAsync(x => x.TopicId, x => x.TotalMinutes);

        var topics = await _db.Topics.Where(t => ids.Contains(t.Id)).ToListAsync();
        foreach (var t in topics)
        {
            t.ActualStudyMinutes = sums.TryGetValue(t.Id, out var total) ? total : 0;
            t.UpdatedAtUtc = DateTime.UtcNow;
        }
        await _db.SaveChangesAsync();
    }

    public async Task<StudySessionDto> GetSessionByIdAsync(int id)
    {
        var s = await _db.StudySessions
            .AsNoTracking()
            .Include(x => x.Technology)
            .Include(x => x.Project)
            .Include(x => x.SessionTopics)
                .ThenInclude(st => st.Topic)
                    .ThenInclude(t => t!.Technology)
            .FirstOrDefaultAsync(x => x.Id == id)
            ?? throw new KeyNotFoundException($"Study session {id} was not found.");

        return MapSession(s);
    }

    public static StudySessionDto MapSession(StudySession s) => new(
        s.Id,
        s.SessionDateUtc,
        s.StartTimeUtc,
        s.EndTimeUtc,
        s.DurationMinutes,
        s.BreakMinutes,
        s.TimerModeUsed,
        s.SessionType,
        s.TechnologyId,
        s.Technology?.Name,
        s.ProjectId,
        s.Project?.Name,
        s.FocusRating,
        s.Notes,
        s.Outcome,
        s.IsManualEntry,
        s.IsDemo,
        s.SessionTopics.Select(st => new SessionTopicItemDto(
            st.TopicId,
            st.Topic?.Name ?? $"Topic #{st.TopicId}",
            st.Topic?.Technology?.Name ?? "General",
            st.AllocatedMinutes
        )).ToList()
    );

    private static void ResetStateRow(ActiveTimerState row)
    {
        row.Status = TimerRunStatus.Idle;
        row.StartedAtUtc = null;
        row.LastResumedAtUtc = null;
        row.AccumulatedStudySeconds = 0;
        row.AccumulatedBreakSeconds = 0;
        row.CurrentCycle = 1;
        row.IsOnBreak = false;
        row.DraftNotes = string.Empty;
        row.DraftOutcome = string.Empty;
        row.SelectedTopicIdsJson = "[]";
        row.UpdatedAtUtc = DateTime.UtcNow;
    }
}
