using System.Text;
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
[Route("api/journal")]
public class JournalController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly ChangelogService _changelog;

    public JournalController(CarbonDbContext db, ChangelogService changelog)
    {
        _db = db;
        _changelog = changelog;
    }

    [HttpGet]
    public async Task<ActionResult<List<JournalEntryDto>>> GetEntries(
        [FromQuery] int? topicId = null,
        [FromQuery] int? sectorId = null,
        [FromQuery] string? search = null)
    {
        var query = _db.JournalEntries
            .AsNoTracking()
            .Include(j => j.Topic)!.ThenInclude(t => t.Technology)
            .Include(j => j.Topic)!.ThenInclude(t => t.Sector)
            .Include(j => j.Versions)
            .AsQueryable();

        if (topicId.HasValue)
            query = query.Where(j => j.TopicId == topicId.Value);
        if (sectorId.HasValue)
            query = query.Where(j => j.Topic!.SectorId == sectorId.Value);

        var entries = await query.OrderByDescending(j => j.UpdatedAtUtc).ToListAsync();
        var mapped = entries.Select(MapJournalEntry).ToList();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLowerInvariant();
            mapped = mapped.Where(j =>
                j.Title.ToLowerInvariant().Contains(term)
                || j.TopicName.ToLowerInvariant().Contains(term)
                || j.PersonalExplanation.ToLowerInvariant().Contains(term)
                || j.KeyTakeaways.ToLowerInvariant().Contains(term)
                || j.FreeformContent.ToLowerInvariant().Contains(term)
                || j.CodeExamples.ToLowerInvariant().Contains(term))
                .ToList();
        }

        return Ok(mapped);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<JournalEntryDto>> GetEntry(int id)
        => Ok(await LoadEntryDtoAsync(id));

    private async Task<JournalEntryDto> LoadEntryDtoAsync(int id)
    {
        var entry = await _db.JournalEntries
            .AsNoTracking()
            .Include(j => j.Topic)!.ThenInclude(t => t!.Technology)
            .Include(j => j.Topic)!.ThenInclude(t => t!.Sector)
            .Include(j => j.Versions)
            .FirstOrDefaultAsync(j => j.Id == id)
            ?? throw new KeyNotFoundException($"Journal entry {id} was not found.");

        return MapJournalEntry(entry);
    }

    [HttpPost]
    public async Task<ActionResult<JournalEntryDto>> CreateEntry([FromBody] UpsertJournalEntryRequest request)
    {
        var topic = await _db.Topics.FindAsync(request.TopicId)
            ?? throw new KeyNotFoundException($"Topic {request.TopicId} was not found.");

        var now = DateTime.UtcNow;
        var entry = new JournalEntry
        {
            TopicId = topic.Id,
            Title = request.Title.Trim(),
            EntryMode = string.IsNullOrWhiteSpace(request.EntryMode) ? "Structured" : request.EntryMode,
            PersonalExplanation = request.PersonalExplanation,
            HowItWorks = request.HowItWorks,
            WhyItIsUsed = request.WhyItIsUsed,
            PracticalExamples = request.PracticalExamples,
            CodeExamples = request.CodeExamples,
            CommonMistakes = request.CommonMistakes,
            ConfusingAreas = request.ConfusingAreas,
            Questions = request.Questions,
            KeyTakeaways = request.KeyTakeaways,
            FreeformContent = request.FreeformContent,
            SelfEvaluationRating = Math.Clamp(request.SelfEvaluationRating, 1, 5),
            RelatedTopicIdsJson = JsonSerializer.Serialize(request.RelatedTopicIds.Distinct().ToList()),
            CurrentVersionNumber = 1,
            IsDemo = false,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        _db.JournalEntries.Add(entry);
        if (topic.Status == TopicStatus.NotStarted && !topic.IsManualStatusOverride)
        {
            topic.Status = TopicStatus.Learning;
            topic.StartedAtUtc ??= now;
        }
        await _db.SaveChangesAsync();

        var v1 = CreateVersionSnapshot(entry, 1, request.ChangeSummary ?? "Initial explanation created", now);
        _db.JournalVersions.Add(v1);
        await _db.SaveChangesAsync();

        await _changelog.LogAsync("JournalCreated", $"Journaled: {entry.Title}", $"Explained {topic.Name} in own words (Self-eval {entry.SelfEvaluationRating}/5).", topicId: topic.Id);

        return Created($"api/journal/{entry.Id}", await LoadEntryDtoAsync(entry.Id));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<JournalEntryDto>> UpdateEntry(int id, [FromBody] UpsertJournalEntryRequest request)
    {
        var entry = await _db.JournalEntries
            .Include(j => j.Versions)
            .FirstOrDefaultAsync(j => j.Id == id)
            ?? throw new KeyNotFoundException($"Journal entry {id} was not found.");

        if (!await _db.Topics.AnyAsync(t => t.Id == request.TopicId))
        {
            throw new KeyNotFoundException($"Topic {request.TopicId} was not found.");
        }

        var now = DateTime.UtcNow;
        var previousMarkdown = BuildCombinedMarkdown(entry);

        entry.TopicId = request.TopicId;
        entry.Title = request.Title.Trim();
        entry.EntryMode = string.IsNullOrWhiteSpace(request.EntryMode) ? entry.EntryMode : request.EntryMode;
        entry.PersonalExplanation = request.PersonalExplanation;
        entry.HowItWorks = request.HowItWorks;
        entry.WhyItIsUsed = request.WhyItIsUsed;
        entry.PracticalExamples = request.PracticalExamples;
        entry.CodeExamples = request.CodeExamples;
        entry.CommonMistakes = request.CommonMistakes;
        entry.ConfusingAreas = request.ConfusingAreas;
        entry.Questions = request.Questions;
        entry.KeyTakeaways = request.KeyTakeaways;
        entry.FreeformContent = request.FreeformContent;
        entry.SelfEvaluationRating = Math.Clamp(request.SelfEvaluationRating, 1, 5);
        entry.RelatedTopicIdsJson = JsonSerializer.Serialize(request.RelatedTopicIds.Distinct().ToList());
        entry.IsDemo = false;
        entry.UpdatedAtUtc = now;

        var newMarkdown = BuildCombinedMarkdown(entry);
        var contentChanged = !string.Equals(previousMarkdown.Trim(), newMarkdown.Trim(), StringComparison.Ordinal);

        // Always preserve historical versions when content changes on manual save, or when autosave occurs >= 2 minutes after last snapshot (or substantial diff)
        var latestVersion = entry.Versions.OrderByDescending(v => v.VersionNumber).FirstOrDefault();
        var shouldCreateVersion = contentChanged && (
            !request.IsAutosave
            || latestVersion == null
            || (now - latestVersion.CreatedAtUtc).TotalMinutes >= 2
            || Math.Abs(newMarkdown.Length - latestVersion.SnapshotMarkdown.Length) >= 120);

        if (shouldCreateVersion)
        {
            var nextVer = (latestVersion?.VersionNumber ?? entry.CurrentVersionNumber) + 1;
            entry.CurrentVersionNumber = nextVer;
            var summary = !string.IsNullOrWhiteSpace(request.ChangeSummary)
                ? request.ChangeSummary.Trim()
                : request.IsAutosave ? "Autosaved snapshot" : $"Manual revision v{nextVer}";
            _db.JournalVersions.Add(CreateVersionSnapshot(entry, nextVer, summary, now));
        }

        await _db.SaveChangesAsync();

        if (!request.IsAutosave && contentChanged)
        {
            await _changelog.LogAsync("JournalUpdated", $"Updated Journal: {entry.Title}", $"Saved v{entry.CurrentVersionNumber} while preserving previous explanation history.", topicId: entry.TopicId);
        }

        return await GetEntry(id);
    }

    [HttpPost("{id:int}/restore/{versionNumber:int}")]
    public async Task<ActionResult<JournalEntryDto>> RestoreVersion(int id, int versionNumber)
    {
        var entry = await _db.JournalEntries
            .Include(j => j.Versions)
            .FirstOrDefaultAsync(j => j.Id == id)
            ?? throw new KeyNotFoundException($"Journal entry {id} was not found.");

        var target = entry.Versions.FirstOrDefault(v => v.VersionNumber == versionNumber)
            ?? throw new KeyNotFoundException($"Version {versionNumber} was not found on journal entry {id}.");

        var now = DateTime.UtcNow;
        try
        {
            using var doc = JsonDocument.Parse(target.SnapshotJson);
            var root = doc.RootElement;
            string GetProp(string name, string fallback) =>
                root.TryGetProperty(name, out var el) && el.ValueKind == JsonValueKind.String ? el.GetString() ?? fallback : fallback;

            entry.PersonalExplanation = GetProp(nameof(entry.PersonalExplanation), entry.PersonalExplanation);
            entry.HowItWorks = GetProp(nameof(entry.HowItWorks), entry.HowItWorks);
            entry.WhyItIsUsed = GetProp(nameof(entry.WhyItIsUsed), entry.WhyItIsUsed);
            entry.PracticalExamples = GetProp(nameof(entry.PracticalExamples), entry.PracticalExamples);
            entry.CodeExamples = GetProp(nameof(entry.CodeExamples), entry.CodeExamples);
            entry.CommonMistakes = GetProp(nameof(entry.CommonMistakes), entry.CommonMistakes);
            entry.ConfusingAreas = GetProp(nameof(entry.ConfusingAreas), entry.ConfusingAreas);
            entry.Questions = GetProp(nameof(entry.Questions), entry.Questions);
            entry.KeyTakeaways = GetProp(nameof(entry.KeyTakeaways), entry.KeyTakeaways);
            entry.FreeformContent = GetProp(nameof(entry.FreeformContent), entry.FreeformContent);
        }
        catch
        {
            entry.FreeformContent = target.SnapshotMarkdown;
        }

        entry.Title = target.Title;
        entry.SelfEvaluationRating = target.SelfEvaluationRating;
        entry.UpdatedAtUtc = now;

        // Preserve non-destructive forward history!
        var nextVer = (entry.Versions.Max(v => (int?)v.VersionNumber) ?? entry.CurrentVersionNumber) + 1;
        entry.CurrentVersionNumber = nextVer;
        _db.JournalVersions.Add(CreateVersionSnapshot(entry, nextVer, $"Restored from v{versionNumber}", now));

        await _db.SaveChangesAsync();
        return await GetEntry(id);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteEntry(int id)
    {
        var entry = await _db.JournalEntries.FindAsync(id)
            ?? throw new KeyNotFoundException($"Journal entry {id} was not found.");

        _db.JournalEntries.Remove(entry);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private static JournalVersion CreateVersionSnapshot(JournalEntry e, int versionNumber, string summary, DateTime nowUtc)
    {
        var snapshotObj = new
        {
            e.EntryMode,
            e.PersonalExplanation,
            e.HowItWorks,
            e.WhyItIsUsed,
            e.PracticalExamples,
            e.CodeExamples,
            e.CommonMistakes,
            e.ConfusingAreas,
            e.Questions,
            e.KeyTakeaways,
            e.FreeformContent,
            e.SelfEvaluationRating
        };

        return new JournalVersion
        {
            JournalEntryId = e.Id,
            VersionNumber = versionNumber,
            Title = e.Title,
            SnapshotMarkdown = BuildCombinedMarkdown(e),
            SnapshotJson = JsonSerializer.Serialize(snapshotObj),
            SelfEvaluationRating = e.SelfEvaluationRating,
            ChangeSummary = summary,
            CreatedAtUtc = nowUtc
        };
    }

    public static string BuildCombinedMarkdown(JournalEntry e)
    {
        if (string.Equals(e.EntryMode, "Freeform", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(e.FreeformContent))
        {
            return e.FreeformContent;
        }

        var sb = new StringBuilder();
        void AddSec(string heading, string body)
        {
            if (!string.IsNullOrWhiteSpace(body))
            {
                sb.AppendLine($"## {heading}");
                sb.AppendLine(body.Trim());
                sb.AppendLine();
            }
        }

        AddSec("Personal Explanation", e.PersonalExplanation);
        AddSec("How It Works", e.HowItWorks);
        AddSec("Why It Is Used", e.WhyItIsUsed);
        AddSec("Practical Examples", e.PracticalExamples);
        AddSec("Code Examples", e.CodeExamples);
        AddSec("Common Mistakes", e.CommonMistakes);
        AddSec("Confusing Areas", e.ConfusingAreas);
        AddSec("Open Questions", e.Questions);
        AddSec("Key Takeaways", e.KeyTakeaways);
        AddSec("Additional Notes", e.FreeformContent);

        return sb.ToString().Trim();
    }

    public static JournalEntryDto MapJournalEntry(JournalEntry j)
    {
        List<int> relatedIds;
        try
        {
            relatedIds = JsonSerializer.Deserialize<List<int>>(j.RelatedTopicIdsJson) ?? new List<int>();
        }
        catch
        {
            relatedIds = new List<int>();
        }

        return new JournalEntryDto(
            j.Id,
            j.TopicId,
            j.Topic?.Name ?? $"Topic #{j.TopicId}",
            j.Topic?.Technology?.Name ?? "General",
            j.Topic?.Sector?.Name ?? "General",
            j.Title,
            j.EntryMode,
            j.PersonalExplanation,
            j.HowItWorks,
            j.WhyItIsUsed,
            j.PracticalExamples,
            j.CodeExamples,
            j.CommonMistakes,
            j.ConfusingAreas,
            j.Questions,
            j.KeyTakeaways,
            j.FreeformContent,
            j.SelfEvaluationRating,
            relatedIds,
            j.CurrentVersionNumber,
            j.IsDemo,
            j.CreatedAtUtc,
            j.UpdatedAtUtc,
            j.Versions
                .OrderByDescending(v => v.VersionNumber)
                .Select(v => new JournalVersionDto(
                    v.Id, v.JournalEntryId, v.VersionNumber, v.Title,
                    v.SnapshotMarkdown, v.SnapshotJson, v.SelfEvaluationRating,
                    v.ChangeSummary, v.CreatedAtUtc))
                .ToList()
        );
    }
}
