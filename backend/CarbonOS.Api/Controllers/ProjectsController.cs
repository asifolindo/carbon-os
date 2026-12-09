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
[Route("api/projects")]
public class ProjectsController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly ChangelogService _changelog;
    private readonly GitHubSyncService _gitHub;

    public ProjectsController(CarbonDbContext db, ChangelogService changelog, GitHubSyncService gitHub)
    {
        _db = db;
        _changelog = changelog;
        _gitHub = gitHub;
    }

    [HttpGet]
    public async Task<ActionResult<List<ProjectDto>>> GetProjects(
        [FromQuery] ProjectStatus? status = null,
        [FromQuery] ProjectCategory? category = null)
    {
        var query = _db.Projects
            .AsNoTracking()
            .Include(p => p.Tasks)
            .Include(p => p.StudySessions)
            .Include(p => p.ProjectTopics)
                .ThenInclude(pt => pt.Topic)
                    .ThenInclude(t => t!.Technology)
            .Include(p => p.ProjectTopics)
                .ThenInclude(pt => pt.Topic)
                    .ThenInclude(t => t!.Sector)
            .AsSplitQuery();

        if (status.HasValue)
            query = query.Where(p => p.Status == status.Value);
        if (category.HasValue)
            query = query.Where(p => p.ProjectType == category.Value);

        var list = await query.OrderByDescending(p => p.UpdatedAtUtc).ToListAsync();
        return Ok(list.Select(MapProject).ToList());
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ProjectDto>> GetProject(int id)
        => Ok(await LoadProjectDtoAsync(id));

    private async Task<ProjectDto> LoadProjectDtoAsync(int id)
    {
        var p = await _db.Projects
            .AsNoTracking()
            .Include(x => x.Tasks)
            .Include(x => x.StudySessions)
            .Include(x => x.ProjectTopics)
                .ThenInclude(pt => pt.Topic)
                    .ThenInclude(t => t!.Technology)
            .Include(x => x.ProjectTopics)
                .ThenInclude(pt => pt.Topic)
                    .ThenInclude(t => t!.Sector)
            .AsSplitQuery()
            .FirstOrDefaultAsync(x => x.Id == id)
            ?? throw new KeyNotFoundException($"Project {id} was not found.");

        return MapProject(p);
    }

    [HttpPost]
    public async Task<ActionResult<ProjectDto>> CreateProject([FromBody] UpsertProjectRequest request)
    {
        var now = DateTime.UtcNow;
        var project = new Project
        {
            Name = request.Name.Trim(),
            ProjectType = request.ProjectType,
            Description = request.Description.Trim(),
            Objectives = request.Objectives.Trim(),
            TechnologyStack = request.TechnologyStack.Trim(),
            Features = request.Features.Trim(),
            Requirements = request.Requirements.Trim(),
            StartDateUtc = request.StartDateUtc ?? now,
            TargetCompletionDateUtc = request.TargetCompletionDateUtc,
            ActualCompletionDateUtc = request.Status == ProjectStatus.Completed ? (request.ActualCompletionDateUtc ?? now) : null,
            Status = request.Status,
            ManualProgressPercent = request.Status == ProjectStatus.Completed ? 100 : request.ManualProgressPercent,
            GitHubUrl = request.GitHubUrl?.Trim(),
            DeploymentUrl = request.DeploymentUrl?.Trim(),
            ScreenshotsJson = JsonSerializer.Serialize(request.Screenshots),
            BugsAndSolutions = request.BugsAndSolutions.Trim(),
            LessonsLearned = request.LessonsLearned.Trim(),
            IsDemo = false,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        _db.Projects.Add(project);
        await _db.SaveChangesAsync();

        await SyncProjectTopicsAsync(project.Id, request.TopicLinks);
        await _changelog.LogAsync("ProjectUpdated", $"Created Project: {project.Name}", $"{project.ProjectType} ({project.Status}).", projectId: project.Id);

        return Created($"api/projects/{project.Id}", await LoadProjectDtoAsync(project.Id));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<ProjectDto>> UpdateProject(int id, [FromBody] UpsertProjectRequest request)
    {
        var project = await _db.Projects.FindAsync(id)
            ?? throw new KeyNotFoundException($"Project {id} was not found.");

        var now = DateTime.UtcNow;
        project.Name = request.Name.Trim();
        project.ProjectType = request.ProjectType;
        project.Description = request.Description.Trim();
        project.Objectives = request.Objectives.Trim();
        project.TechnologyStack = request.TechnologyStack.Trim();
        project.Features = request.Features.Trim();
        project.Requirements = request.Requirements.Trim();
        project.StartDateUtc = request.StartDateUtc;
        project.TargetCompletionDateUtc = request.TargetCompletionDateUtc;
        project.Status = request.Status;
        if (request.Status == ProjectStatus.Completed)
        {
            project.ActualCompletionDateUtc ??= request.ActualCompletionDateUtc ?? now;
            project.ManualProgressPercent = 100;
        }
        else
        {
            project.ActualCompletionDateUtc = request.ActualCompletionDateUtc;
            project.ManualProgressPercent = request.ManualProgressPercent;
        }
        project.GitHubUrl = request.GitHubUrl?.Trim();
        project.DeploymentUrl = request.DeploymentUrl?.Trim();
        project.ScreenshotsJson = JsonSerializer.Serialize(request.Screenshots);
        project.BugsAndSolutions = request.BugsAndSolutions.Trim();
        project.LessonsLearned = request.LessonsLearned.Trim();
        project.IsDemo = false;
        project.UpdatedAtUtc = now;

        await _db.SaveChangesAsync();
        await SyncProjectTopicsAsync(id, request.TopicLinks);
        await _changelog.LogAsync("ProjectUpdated", $"Updated Project: {project.Name}", $"Status: {project.Status}.", projectId: project.Id);

        return await GetProject(id);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteProject(int id)
    {
        var project = await _db.Projects
            .Include(p => p.Tasks)
            .FirstOrDefaultAsync(p => p.Id == id)
            ?? throw new KeyNotFoundException($"Project {id} was not found.");

        foreach (var t in project.Tasks) t.ParentTaskId = null;
        await _db.SaveChangesAsync();

        _db.Projects.Remove(project);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ==================== KANBAN TASKS & SUBTASKS ====================

    [HttpPost("{projectId:int}/tasks")]
    public async Task<ActionResult<ProjectDto>> CreateTask(int projectId, [FromBody] UpsertProjectTaskRequest request)
    {
        var project = await _db.Projects.Include(p => p.Tasks).FirstOrDefaultAsync(p => p.Id == projectId)
            ?? throw new KeyNotFoundException($"Project {projectId} was not found.");

        var nextOrder = project.Tasks.Count == 0 ? 1 : project.Tasks.Max(t => t.OrderIndex) + 1;
        var task = new ProjectTask
        {
            ProjectId = projectId,
            ParentTaskId = request.ParentTaskId,
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            KanbanStatus = request.KanbanStatus,
            Priority = request.Priority,
            DeadlineUtc = request.DeadlineUtc,
            OrderIndex = request.OrderIndex > 0 ? request.OrderIndex : nextOrder,
            CompletedAtUtc = request.KanbanStatus == KanbanTaskStatus.Done ? DateTime.UtcNow : null
        };
        _db.ProjectTasks.Add(task);
        project.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return await GetProject(projectId);
    }

    [HttpPut("{projectId:int}/tasks/{taskId:int}")]
    public async Task<ActionResult<ProjectDto>> UpdateTask(int projectId, int taskId, [FromBody] UpsertProjectTaskRequest request)
    {
        var task = await _db.ProjectTasks
            .FirstOrDefaultAsync(t => t.ProjectId == projectId && t.Id == taskId)
            ?? throw new KeyNotFoundException($"Task {taskId} was not found.");

        task.ParentTaskId = request.ParentTaskId == taskId ? null : request.ParentTaskId;
        task.Title = request.Title.Trim();
        task.Description = request.Description.Trim();
        task.KanbanStatus = request.KanbanStatus;
        task.Priority = request.Priority;
        task.DeadlineUtc = request.DeadlineUtc;
        if (request.OrderIndex > 0) task.OrderIndex = request.OrderIndex;
        task.CompletedAtUtc = request.KanbanStatus == KanbanTaskStatus.Done
            ? (task.CompletedAtUtc ?? DateTime.UtcNow)
            : null;

        var project = await _db.Projects.FindAsync(projectId);
        if (project != null) project.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return await GetProject(projectId);
    }

    [HttpPatch("{projectId:int}/tasks/{taskId:int}/status")]
    public async Task<ActionResult<ProjectDto>> UpdateTaskStatus(int projectId, int taskId, [FromQuery] KanbanTaskStatus status)
    {
        var task = await _db.ProjectTasks
            .FirstOrDefaultAsync(t => t.ProjectId == projectId && t.Id == taskId)
            ?? throw new KeyNotFoundException($"Task {taskId} was not found.");

        task.KanbanStatus = status;
        task.CompletedAtUtc = status == KanbanTaskStatus.Done ? DateTime.UtcNow : null;

        var project = await _db.Projects.Include(p => p.Tasks).FirstOrDefaultAsync(p => p.Id == projectId);
        if (project != null)
        {
            project.UpdatedAtUtc = DateTime.UtcNow;
            if (project.Tasks.Count > 0 && project.Tasks.All(t => t.KanbanStatus == KanbanTaskStatus.Done))
            {
                project.Status = ProjectStatus.Completed;
                project.ActualCompletionDateUtc ??= DateTime.UtcNow;
            }
            else if (project.Status == ProjectStatus.Planned && status != KanbanTaskStatus.ToDo)
            {
                project.Status = ProjectStatus.InProgress;
            }
        }

        await _db.SaveChangesAsync();
        return await GetProject(projectId);
    }

    [HttpDelete("{projectId:int}/tasks/{taskId:int}")]
    public async Task<ActionResult<ProjectDto>> DeleteTask(int projectId, int taskId)
    {
        var task = await _db.ProjectTasks
            .Include(t => t.Subtasks)
            .FirstOrDefaultAsync(t => t.ProjectId == projectId && t.Id == taskId)
            ?? throw new KeyNotFoundException($"Task {taskId} was not found.");

        foreach (var sub in task.Subtasks) sub.ParentTaskId = null;
        _db.ProjectTasks.Remove(task);
        await _db.SaveChangesAsync();

        return await GetProject(projectId);
    }

    // ==================== GITHUB REPOSITORY SYNC & ISSUE IMPORT ====================

    [HttpGet("{id:int}/github-sync")]
    public async Task<ActionResult<GitHubRepoSyncDto>> SyncGitHubRepo(int id, [FromQuery] string? repoUrl = null)
    {
        var project = await _db.Projects.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id)
            ?? throw new KeyNotFoundException($"Project {id} was not found.");

        var targetUrl = !string.IsNullOrWhiteSpace(repoUrl) ? repoUrl : project.GitHubUrl;
        var sync = await _gitHub.FetchRepoActivityAsync(targetUrl);
        return Ok(sync);
    }

    [HttpPost("{id:int}/github-import-issues")]
    public async Task<ActionResult<GitHubIssueImportResultDto>> ImportGitHubIssues(int id)
    {
        var project = await _db.Projects
            .Include(p => p.Tasks)
            .FirstOrDefaultAsync(p => p.Id == id)
            ?? throw new KeyNotFoundException($"Project {id} was not found.");

        var sync = await _gitHub.FetchRepoActivityAsync(project.GitHubUrl);
        var (imported, skipped) = await _gitHub.ImportIssuesToProjectTasksAsync(project, sync.OpenIssues);

        if (imported > 0)
        {
            await _changelog.LogAsync(
                "ProjectUpdated",
                $"Imported {imported} GitHub Issue(s) into {project.Name}",
                $"Synced from {sync.FullName}.",
                projectId: project.Id);
        }

        var reloaded = await LoadProjectDtoAsync(id);
        return Ok(new GitHubIssueImportResultDto(imported, skipped, reloaded));
    }

    private async Task SyncProjectTopicsAsync(int projectId, List<UpsertProjectTopicLinkRequest> links)
    {
        var existing = await _db.ProjectTopics.Where(pt => pt.ProjectId == projectId).ToListAsync();
        _db.ProjectTopics.RemoveRange(existing);
        await _db.SaveChangesAsync();

        var validTopicIds = (await _db.Topics.Select(t => t.Id).ToListAsync()).ToHashSet();
        foreach (var link in links.GroupBy(l => l.TopicId).Select(g => g.First()))
        {
            if (validTopicIds.Contains(link.TopicId))
            {
                _db.ProjectTopics.Add(new ProjectTopic
                {
                    ProjectId = projectId,
                    TopicId = link.TopicId,
                    ApplicationLevel = link.ApplicationLevel,
                    SkillsDemonstrated = link.SkillsDemonstrated.Trim(),
                    ImplementationNotes = link.ImplementationNotes.Trim()
                });
            }
        }
        await _db.SaveChangesAsync();
        await _changelog.EvaluateMilestonesAsync();
    }

    public static ProjectDto MapProject(Project p)
    {
        List<string> screenshots;
        try { screenshots = JsonSerializer.Deserialize<List<string>>(p.ScreenshotsJson) ?? new List<string>(); }
        catch { screenshots = new List<string>(); }

        var progress = p.Status == ProjectStatus.Completed
            ? 100
            : p.Tasks.Count > 0
                ? (int)Math.Round(p.Tasks.Count(t => t.KanbanStatus == KanbanTaskStatus.Done) * 100.0 / p.Tasks.Count)
                : p.ManualProgressPercent;

        return new ProjectDto(
            p.Id,
            p.Name,
            p.ProjectType,
            p.Description,
            p.Objectives,
            p.TechnologyStack,
            p.Features,
            p.Requirements,
            p.StartDateUtc,
            p.TargetCompletionDateUtc,
            p.ActualCompletionDateUtc,
            p.Status,
            progress,
            p.GitHubUrl,
            p.DeploymentUrl,
            screenshots,
            p.BugsAndSolutions,
            p.LessonsLearned,
            p.IsDemo,
            p.StudySessions.Sum(s => s.DurationMinutes),
            p.CreatedAtUtc,
            p.UpdatedAtUtc,
            p.Tasks.OrderBy(t => t.OrderIndex).ThenBy(t => t.Id).Select(t => new ProjectTaskDto(
                t.Id, t.ProjectId, t.ParentTaskId, t.Title, t.Description,
                t.KanbanStatus, t.Priority, t.DeadlineUtc, t.OrderIndex, t.CompletedAtUtc
            )).ToList(),
            p.ProjectTopics.Select(pt => new ProjectTopicDto(
                pt.TopicId,
                pt.Topic?.Name ?? $"Topic #{pt.TopicId}",
                pt.Topic?.Technology?.Name ?? "General",
                pt.Topic?.Sector?.Name ?? "General",
                pt.Topic?.Status ?? TopicStatus.NotStarted,
                pt.ApplicationLevel,
                pt.SkillsDemonstrated,
                pt.ImplementationNotes
            )).ToList()
        );
    }
}
