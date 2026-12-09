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
[Route("api")]
public class TimerSessionsController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly StudyTimerService _timer;

    public TimerSessionsController(CarbonDbContext db, StudyTimerService timer)
    {
        _db = db;
        _timer = timer;
    }

    // ==================== ACTIVE STUDY TIMER ====================

    [HttpGet("timer/state")]
    public async Task<ActionResult<ActiveTimerStateDto>> GetTimerState()
        => Ok(await _timer.GetLiveStateAsync());

    [HttpPost("timer/start")]
    public async Task<ActionResult<ActiveTimerStateDto>> StartTimer([FromBody] StartTimerRequest request)
        => Ok(await _timer.StartAsync(request));

    [HttpPost("timer/pause")]
    public async Task<ActionResult<ActiveTimerStateDto>> PauseTimer()
        => Ok(await _timer.PauseAsync());

    [HttpPost("timer/resume")]
    public async Task<ActionResult<ActiveTimerStateDto>> ResumeTimer()
        => Ok(await _timer.ResumeAsync());

    [HttpPost("timer/phase")]
    public async Task<ActionResult<ActiveTimerStateDto>> SwitchPomodoroPhase()
        => Ok(await _timer.SwitchPomodoroPhaseAsync());

    [HttpPut("timer/draft")]
    public async Task<ActionResult<ActiveTimerStateDto>> UpdateDraft([FromBody] UpdateTimerDraftRequest request)
        => Ok(await _timer.UpdateDraftAsync(request));

    [HttpPost("timer/restart")]
    public async Task<ActionResult<ActiveTimerStateDto>> RestartTimer()
        => Ok(await _timer.RestartAsync());

    [HttpPost("timer/discard")]
    public async Task<ActionResult<ActiveTimerStateDto>> DiscardTimer()
        => Ok(await _timer.DiscardAsync());

    [HttpPost("timer/stop")]
    public async Task<ActionResult<StudySessionDto>> StopTimer([FromBody] StopTimerRequest request)
        => Ok(await _timer.StopAndSaveAsync(request));

    // ==================== STUDY SESSION HISTORY & MANUAL ENTRY ====================

    [HttpGet("sessions")]
    public async Task<ActionResult<List<StudySessionDto>>> GetSessions(
        [FromQuery] int? topicId = null,
        [FromQuery] int? technologyId = null,
        [FromQuery] int? projectId = null,
        [FromQuery] StudySessionType? sessionType = null,
        [FromQuery] DateTime? fromUtc = null,
        [FromQuery] DateTime? toUtc = null,
        [FromQuery] string? search = null)
    {
        var query = _db.StudySessions
            .AsNoTracking()
            .Include(s => s.Technology)
            .Include(s => s.Project)
            .Include(s => s.SessionTopics)
                .ThenInclude(st => st.Topic)
                    .ThenInclude(t => t!.Technology)
            .AsQueryable();

        if (topicId.HasValue)
            query = query.Where(s => s.SessionTopics.Any(st => st.TopicId == topicId.Value));
        if (technologyId.HasValue)
            query = query.Where(s => s.TechnologyId == technologyId.Value);
        if (projectId.HasValue)
            query = query.Where(s => s.ProjectId == projectId.Value);
        if (sessionType.HasValue)
            query = query.Where(s => s.SessionType == sessionType.Value);
        if (fromUtc.HasValue)
            query = query.Where(s => s.StartTimeUtc >= fromUtc.Value);
        if (toUtc.HasValue)
            query = query.Where(s => s.StartTimeUtc <= toUtc.Value);

        var items = await query
            .OrderByDescending(s => s.StartTimeUtc)
            .ToListAsync();

        var mapped = items.Select(StudyTimerService.MapSession).ToList();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            mapped = mapped.Where(s =>
                s.Notes.ToLowerInvariant().Contains(term)
                || s.Outcome.ToLowerInvariant().Contains(term)
                || (s.TechnologyName?.ToLowerInvariant().Contains(term) ?? false)
                || (s.ProjectName?.ToLowerInvariant().Contains(term) ?? false)
                || s.Topics.Any(t => t.TopicName.ToLowerInvariant().Contains(term)))
                .ToList();
        }

        return Ok(mapped);
    }

    [HttpGet("sessions/{id:int}")]
    public async Task<ActionResult<StudySessionDto>> GetSession(int id)
        => Ok(await _timer.GetSessionByIdAsync(id));

    [HttpPost("sessions")]
    public async Task<ActionResult<StudySessionDto>> CreateManualSession([FromBody] UpsertStudySessionRequest request)
    {
        var created = await _timer.CreateManualSessionAsync(request);
        return Created($"api/sessions/{created.Id}", created);
    }

    [HttpPut("sessions/{id:int}")]
    public async Task<ActionResult<StudySessionDto>> UpdateSession(int id, [FromBody] UpsertStudySessionRequest request)
        => Ok(await _timer.UpdateSessionAsync(id, request));

    [HttpDelete("sessions/{id:int}")]
    public async Task<IActionResult> DeleteSession(int id)
    {
        await _timer.DeleteSessionAsync(id);
        return NoContent();
    }
}
