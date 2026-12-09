using System.ComponentModel.DataAnnotations;
using System.Net.Http.Headers;
using System.Text.Json;
using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Models.Enums;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Services;

public class GitHubSyncService
{
    private readonly CarbonDbContext _db;
    private readonly IHttpClientFactory _httpFactory;

    public GitHubSyncService(CarbonDbContext db, IHttpClientFactory httpFactory)
    {
        _db = db;
        _httpFactory = httpFactory;
    }

    public static bool TryParseOwnerRepo(string? input, out string owner, out string repo)
    {
        owner = string.Empty;
        repo = string.Empty;
        if (string.IsNullOrWhiteSpace(input)) return false;

        var trimmed = input.Trim().TrimEnd('/');
        if (trimmed.EndsWith(".git", StringComparison.OrdinalIgnoreCase))
        {
            trimmed = trimmed[..^4];
        }

        // Accept full URL (https://github.com/owner/repo) or shorthand (owner/repo)
        if (Uri.TryCreate(trimmed, UriKind.Absolute, out var uri))
        {
            if (!uri.Host.EndsWith("github.com", StringComparison.OrdinalIgnoreCase))
            {
                return false;
            }
            var segs = uri.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
            if (segs.Length < 2) return false;
            owner = segs[0];
            repo = segs[1];
            return true;
        }

        var parts = trimmed.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length == 2 && !parts[0].Contains(' ') && !parts[1].Contains(' '))
        {
            owner = parts[0];
            repo = parts[1];
            return true;
        }

        return false;
    }

    public async Task<GitHubRepoSyncDto> FetchRepoActivityAsync(string? repoUrl)
    {
        if (!TryParseOwnerRepo(repoUrl, out var owner, out var repo))
        {
            throw new ValidationException("Enter a valid GitHub repository URL (e.g. https://github.com/owner/repo or owner/repo).");
        }

        var settings = await _db.UserSettings.AsNoTracking().FirstOrDefaultAsync();
        var pat = settings?.GitHubPersonalAccessToken;

        var client = _httpFactory.CreateClient();
        client.BaseAddress = new Uri("https://api.github.com/");
        client.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("CarbonOS", "1.0"));
        client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        if (!string.IsNullOrWhiteSpace(pat))
        {
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", pat.Trim());
        }

        var repoRes = await client.GetAsync($"repos/{Uri.EscapeDataString(owner)}/{Uri.EscapeDataString(repo)}");
        if (!repoRes.IsSuccessStatusCode)
        {
            var reason = (int)repoRes.StatusCode == 404
                ? $"GitHub repository '{owner}/{repo}' was not found (if it is private, save a Personal Access Token in Settings)."
                : $"GitHub API returned {(int)repoRes.StatusCode} ({repoRes.ReasonPhrase}).";
            throw new InvalidOperationException(reason);
        }

        using var repoDoc = JsonDocument.Parse(await repoRes.Content.ReadAsStringAsync());
        var root = repoDoc.RootElement;

        var fullName = root.TryGetProperty("full_name", out var fn) ? fn.GetString() ?? $"{owner}/{repo}" : $"{owner}/{repo}";
        var htmlUrl = root.TryGetProperty("html_url", out var hu) ? hu.GetString() ?? $"https://github.com/{owner}/{repo}" : $"https://github.com/{owner}/{repo}";
        var desc = root.TryGetProperty("description", out var d) && d.ValueKind == JsonValueKind.String ? d.GetString() ?? "" : "";
        var lang = root.TryGetProperty("language", out var lg) && lg.ValueKind == JsonValueKind.String ? lg.GetString() ?? "Polyglot" : "Polyglot";
        var stars = root.TryGetProperty("stargazers_count", out var st) ? st.GetInt32() : 0;
        var forks = root.TryGetProperty("forks_count", out var fk) ? fk.GetInt32() : 0;
        var openIssuesCount = root.TryGetProperty("open_issues_count", out var oi) ? oi.GetInt32() : 0;
        var defaultBranch = root.TryGetProperty("default_branch", out var db) && db.ValueKind == JsonValueKind.String ? db.GetString() ?? "main" : "main";
        var isPrivate = root.TryGetProperty("private", out var pr) && pr.ValueKind == JsonValueKind.True;
        DateTime? pushedAt = root.TryGetProperty("pushed_at", out var pa) && pa.ValueKind == JsonValueKind.String && DateTime.TryParse(pa.GetString(), out var dt)
            ? dt.ToUniversalTime()
            : null;

        // Fetch recent commits & open issues in parallel
        var commitsTask = client.GetAsync($"repos/{Uri.EscapeDataString(owner)}/{Uri.EscapeDataString(repo)}/commits?per_page=5");
        var issuesTask = client.GetAsync($"repos/{Uri.EscapeDataString(owner)}/{Uri.EscapeDataString(repo)}/issues?state=open&per_page=15");
        await Task.WhenAll(commitsTask, issuesTask);

        var commits = new List<GitHubCommitItemDto>();
        if (commitsTask.Result.IsSuccessStatusCode)
        {
            using var cDoc = JsonDocument.Parse(await commitsTask.Result.Content.ReadAsStringAsync());
            if (cDoc.RootElement.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in cDoc.RootElement.EnumerateArray())
                {
                    var sha = item.TryGetProperty("sha", out var sEl) ? sEl.GetString() ?? "" : "";
                    var shortSha = sha.Length >= 7 ? sha[..7] : sha;
                    var cUrl = item.TryGetProperty("html_url", out var cu) ? cu.GetString() ?? htmlUrl : htmlUrl;
                    var msg = "";
                    var author = owner;
                    var cDate = DateTime.UtcNow;

                    if (item.TryGetProperty("commit", out var commitObj))
                    {
                        if (commitObj.TryGetProperty("message", out var mEl) && mEl.ValueKind == JsonValueKind.String)
                        {
                            msg = (mEl.GetString() ?? "").Split('\n')[0].Trim();
                        }
                        if (commitObj.TryGetProperty("author", out var aObj))
                        {
                            if (aObj.TryGetProperty("name", out var nEl) && nEl.ValueKind == JsonValueKind.String)
                                author = nEl.GetString() ?? owner;
                            if (aObj.TryGetProperty("date", out var dtEl) && dtEl.ValueKind == JsonValueKind.String && DateTime.TryParse(dtEl.GetString(), out var parsedCDate))
                                cDate = parsedCDate.ToUniversalTime();
                        }
                    }

                    commits.Add(new GitHubCommitItemDto(sha, shortSha, msg, author, cDate, cUrl));
                }
            }
        }

        var issues = new List<GitHubIssueItemDto>();
        if (issuesTask.Result.IsSuccessStatusCode)
        {
            using var iDoc = JsonDocument.Parse(await issuesTask.Result.Content.ReadAsStringAsync());
            if (iDoc.RootElement.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in iDoc.RootElement.EnumerateArray())
                {
                    // Skip pull requests returned by GitHub's /issues endpoint
                    if (item.TryGetProperty("pull_request", out _)) continue;

                    var num = item.TryGetProperty("number", out var numEl) ? numEl.GetInt32() : 0;
                    var title = item.TryGetProperty("title", out var tEl) ? tEl.GetString() ?? "" : "";
                    var iUrl = item.TryGetProperty("html_url", out var iu) ? iu.GetString() ?? htmlUrl : htmlUrl;
                    var created = item.TryGetProperty("created_at", out var crEl) && crEl.ValueKind == JsonValueKind.String && DateTime.TryParse(crEl.GetString(), out var parsedIDate)
                        ? parsedIDate.ToUniversalTime()
                        : DateTime.UtcNow;

                    var labels = new List<string>();
                    if (item.TryGetProperty("labels", out var lblArr) && lblArr.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var l in lblArr.EnumerateArray())
                        {
                            if (l.TryGetProperty("name", out var ln) && ln.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(ln.GetString()))
                            {
                                labels.Add(ln.GetString()!);
                            }
                        }
                    }

                    issues.Add(new GitHubIssueItemDto(num, title, iUrl, labels, created));
                }
            }
        }

        return new GitHubRepoSyncDto(
            owner,
            repo,
            fullName,
            htmlUrl,
            desc,
            lang,
            stars,
            forks,
            issues.Count > 0 ? Math.Max(issues.Count, openIssuesCount) : openIssuesCount,
            defaultBranch,
            pushedAt,
            isPrivate,
            commits,
            issues
        );
    }

    public async Task<(int Imported, int Skipped)> ImportIssuesToProjectTasksAsync(Project project, List<GitHubIssueItemDto> openIssues)
    {
        var existingTitles = project.Tasks.Select(t => t.Title.Trim().ToLowerInvariant()).ToHashSet();
        var nextOrder = project.Tasks.Count == 0 ? 1 : project.Tasks.Max(t => t.OrderIndex) + 1;
        var imported = 0;
        var skipped = 0;

        foreach (var issue in openIssues)
        {
            var prefixedTitle = $"[GH-#{issue.Number}] {issue.Title}".Trim();
            if (prefixedTitle.Length > 245) prefixedTitle = prefixedTitle[..245];

            if (existingTitles.Contains(prefixedTitle.ToLowerInvariant())
                || project.Tasks.Any(t => t.Title.Contains($"[GH-#{issue.Number}]", StringComparison.OrdinalIgnoreCase)))
            {
                skipped++;
                continue;
            }

            var priority = issue.Labels.Any(l => l.Contains("bug", StringComparison.OrdinalIgnoreCase) || l.Contains("critical", StringComparison.OrdinalIgnoreCase))
                ? PriorityLevel.High
                : PriorityLevel.Medium;

            _db.ProjectTasks.Add(new ProjectTask
            {
                ProjectId = project.Id,
                Title = prefixedTitle,
                Description = $"Imported from GitHub Issue #{issue.Number}: {issue.HtmlUrl}",
                KanbanStatus = KanbanTaskStatus.ToDo,
                Priority = priority,
                OrderIndex = nextOrder++
            });
            existingTitles.Add(prefixedTitle.ToLowerInvariant());
            imported++;
        }

        if (imported > 0)
        {
            project.UpdatedAtUtc = DateTime.UtcNow;
            await _db.SaveChangesAsync();
        }

        return (imported, skipped);
    }
}
