using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using CarbonOS.Api.Controllers;
using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Dtos;
using CarbonOS.Api.Models.Enums;
using CarbonOS.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace CarbonOS.Tests;

/// <summary>
/// Full HTTP end-to-end integration tests running against an isolated SQL Server LocalDB database,
/// verifying real EF Core SQL Server migrations, seed data, cross-module Topic identity,
/// mastery evidence evaluation, Hive Mind payload generation, and full backup/restore round-tripping.
/// </summary>
public class FullApiWorkflowIntegrationTests : IDisposable
{
    private readonly string _testDbName;
    private readonly WebApplicationFactory<Program> _factory;
    private readonly HttpClient _client;
    private readonly JsonSerializerOptions _jsonOptions;

    public FullApiWorkflowIntegrationTests()
    {
        _testDbName = $"CarbonOS_Test_{Guid.NewGuid():N}";
        var testConnStr = $"Server=(localdb)\\MSSQLLocalDB;Database={_testDbName};Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True";

        _factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("Development");
            builder.ConfigureAppConfiguration((_, config) =>
            {
                config.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:DefaultConnection"] = testConnStr
                });
            });
        });

        _client = _factory.CreateClient();
        _jsonOptions = new JsonSerializerOptions
        {
            PropertyNameCaseInsensitive = true,
            Converters = { new JsonStringEnumConverter() }
        };
    }

    [Fact]
    public async Task EndToEnd_SqlServer_CrossModuleWorkflow_UpdatesSharedTopicAndAnalytics()
    {
        // 1. Health & Register a brand-new multi-tenant user (triggers SQL Server MigrateAsync + SeedAsync)
        var healthRes = await _client.GetAsync("/api/health");
        Assert.Equal(HttpStatusCode.OK, healthRes.StatusCode);

        // Unauthenticated requests to protected workspace endpoints must return 401
        var unauthDash = await _client.GetAsync("/api/dashboard");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthDash.StatusCode);

        var regRes = await _client.PostAsJsonAsync("/api/auth/register", new
        {
            email = $"e2e-{Guid.NewGuid():N}@carbon.os",
            password = "Password123!",
            displayName = "E2E Multi-User",
            template = "dotnet-fullstack"
        });
        Assert.Equal(HttpStatusCode.Created, regRes.StatusCode);
        var authPayload = await regRes.Content.ReadFromJsonAsync<AuthResponseDto>(_jsonOptions);
        Assert.NotNull(authPayload);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", authPayload!.Token);

        var dashBefore = await _client.GetFromJsonAsync<DashboardSummaryDto>("/api/dashboard", _jsonOptions);
        Assert.NotNull(dashBefore);
        Assert.True(dashBefore!.TotalTopics >= 6);
        Assert.False(dashBefore.HasDemoData); // New registered users must start with 0 fake demo activity!

        // 2. Create a new Central Topic
        var techs = await _client.GetFromJsonAsync<List<TechnologyDto>>("/api/technologies", _jsonOptions);
        var aspnet = techs!.First(t => t.Slug == "aspnet-core");

        var createTopicRes = await _client.PostAsJsonAsync("/api/topics", new
        {
            name = "ASP.NET Core Rate Limiting Middleware",
            description = "Fixed window, sliding window, token bucket, and concurrency limiters.",
            sectorId = aspnet.SectorId,
            technologyId = aspnet.Id,
            difficulty = "Intermediate",
            priority = "High",
            status = "NotStarted",
            estimatedMinutes = 75
        });
        Assert.Equal(HttpStatusCode.Created, createTopicRes.StatusCode);
        var newTopic = await createTopicRes.Content.ReadFromJsonAsync<TopicSummaryDto>(_jsonOptions);
        Assert.NotNull(newTopic);

        // 3. Log a Manual Study Session referencing this new topic -> updates ActualStudyMinutes & Status!
        var sessionRes = await _client.PostAsJsonAsync("/api/sessions", new
        {
            startTimeUtc = DateTime.UtcNow.AddMinutes(-40),
            durationMinutes = 40,
            breakMinutes = 5,
            timerModeUsed = "Pomodoro",
            sessionType = "Learning",
            technologyId = aspnet.Id,
            focusRating = 5,
            notes = "Configured AddRateLimiter with token bucket policy.",
            outcome = "Verified 429 TooManyRequests behavior.",
            topicIds = new[] { newTopic!.Id }
        });
        Assert.Equal(HttpStatusCode.Created, sessionRes.StatusCode);

        // 4. Write a Knowledge Journal entry
        var jrnlRes = await _client.PostAsJsonAsync("/api/journal", new
        {
            topicId = newTopic.Id,
            title = "Rate Limiting in ASP.NET Core 10",
            entryMode = "Structured",
            personalExplanation = "Protects endpoints from traffic spikes using built-in PartitionedRateLimiter policies.",
            codeExamples = "```csharp\nbuilder.Services.AddRateLimiter(...);\n```",
            keyTakeaways = "Token bucket handles bursts smoothly.",
            selfEvaluationRating = 4,
            relatedTopicIds = Array.Empty<int>()
        });
        Assert.Equal(HttpStatusCode.Created, jrnlRes.StatusCode);

        // 5. Submit Practice Assessment
        var pracRes = await _client.PostAsJsonAsync("/api/practice/records", new
        {
            topicId = newTopic.Id,
            practiceType = "CodingExercise",
            questionOrTask = "Implement per-IP sliding window rate limiter.",
            userAnswer = "Partitioned by RemoteIpAddress with 60s window.",
            outcome = "Passed",
            objectiveScorePercent = 95,
            selfRating = 5,
            mistakes = "",
            weakPoints = "",
            notes = "Clean implementation"
        });
        Assert.Equal(HttpStatusCode.Created, pracRes.StatusCode);

        // 6. Complete a Spaced Repetition Revision
        var revRes = await _client.PostAsJsonAsync("/api/revisions/complete", new
        {
            topicId = newTopic.Id,
            promptTypeUsed = "Explain the concept without notes",
            recallNotes = "Recalled fixed, sliding, token bucket, concurrency.",
            forgottenDetails = "",
            recallQuality = 5,
            durationMinutes = 8
        });
        Assert.Equal(HttpStatusCode.OK, revRes.StatusCode);

        // 7. Create a Project applying this topic
        var projRes = await _client.PostAsJsonAsync("/api/projects", new
        {
            name = "Gateway Rate Limiter Sandbox",
            projectType = "MiniProject",
            status = "InProgress",
            technologyStack = "C#, ASP.NET Core 10",
            description = "Testing rate limit policies.",
            topicLinks = new[]
            {
                new
                {
                    topicId = newTopic.Id,
                    applicationLevel = "Applied",
                    skillsDemonstrated = "Configured sliding window policy.",
                    implementationNotes = ""
                }
            }
        });
        Assert.Equal(HttpStatusCode.Created, projRes.StatusCode);

        // 8. Verify 360 Topic Detail reflects ALL 5 pillars & automatically promoted to Mastered!
        var detail = await _client.GetFromJsonAsync<TopicDetailDto>($"/api/topics/{newTopic.Id}", _jsonOptions);
        Assert.NotNull(detail);
        Assert.Equal(40, detail!.Topic.ActualStudyMinutes);
        Assert.Equal(100, detail.Topic.Evidence.EvidenceScorePercent);
        Assert.True(detail.Topic.Evidence.MeetsMasteryCriteria);
        Assert.Equal(TopicStatus.Mastered, detail.Topic.Status);
        Assert.Single(detail.JournalEntries);
        Assert.Single(detail.PracticeRecords);
        Assert.Single(detail.Projects);

        // 9. Verify Hive Mind & Global Search include the new topic!
        var hive = await _client.GetFromJsonAsync<HiveMindPayloadDto>("/api/hivemind", _jsonOptions);
        Assert.Contains(hive!.Nodes, n => n.Id == newTopic.Id && n.AppliedProjectCount == 1);

        var searchHits = await _client.GetFromJsonAsync<List<GlobalSearchHitDto>>("/api/search?q=Rate%20Limiting", _jsonOptions);
        Assert.NotNull(searchHits);
        Assert.Contains(searchHits!, h => h.Category == "Topic" && h.Id == newTopic.Id);
        Assert.Contains(searchHits!, h => h.Category == "Journal");
    }

    [Fact]
    public async Task SqlServer_BackupExportAndImport_RoundTripsFullWorkspaceCleanly()
    {
        var demoLoginRes = await _client.PostAsync("/api/auth/demo", null);
        Assert.Equal(HttpStatusCode.OK, demoLoginRes.StatusCode);
        var authPayload = await demoLoginRes.Content.ReadFromJsonAsync<AuthResponseDto>(_jsonOptions);
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", authPayload!.Token);

        var exportRes = await _client.GetAsync("/api/data/export");
        Assert.Equal(HttpStatusCode.OK, exportRes.StatusCode);
        var bundle = await exportRes.Content.ReadFromJsonAsync<CarbonBackupBundle>(_jsonOptions);
        Assert.NotNull(bundle);
        var originalTopicCount = bundle!.Topics.Count;
        var originalEdgeCount = bundle.TopicRelationships.Count;

        var importRes = await _client.PostAsJsonAsync("/api/data/import", bundle, _jsonOptions);
        Assert.Equal(HttpStatusCode.OK, importRes.StatusCode);

        var topicsAfter = await _client.GetFromJsonAsync<List<TopicSummaryDto>>("/api/topics", _jsonOptions);
        var edgesAfter = await _client.GetFromJsonAsync<List<TopicRelationshipDto>>("/api/relationships", _jsonOptions);

        Assert.Equal(originalTopicCount, topicsAfter!.Count);
        Assert.Equal(originalEdgeCount, edgesAfter!.Count);
    }

    public void Dispose()
    {
        try
        {
            using var scope = _factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<CarbonDbContext>();
            db.Database.EnsureDeleted();
        }
        catch
        {
            // ignore cleanup errors if database wasn't opened
        }
        _client.Dispose();
        _factory.Dispose();
    }
}
