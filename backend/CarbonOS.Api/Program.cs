using System.Text.Json.Serialization;
using CarbonOS.Api.Data;
using CarbonOS.Api.Middleware;
using CarbonOS.Api.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? "Server=(localdb)\\MSSQLLocalDB;Database=CarbonLearningOS;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True";

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUserService, HttpContextCurrentUserService>();
builder.Services.AddSingleton<CarbonTokenService>();

builder.Services.AddDbContext<CarbonDbContext>(options =>
{
    if (!options.IsConfigured)
    {
        options.UseSqlServer(connectionString);
    }
});

// Register application domain services
builder.Services.AddHttpClient();
builder.Services.AddScoped<ChangelogService>();
builder.Services.AddScoped<TopicIntelligenceService>();
builder.Services.AddScoped<SpacedRepetitionService>();
builder.Services.AddScoped<StudyTimerService>();
builder.Services.AddScoped<DataManagementService>();
builder.Services.AddScoped<GitHubSyncService>();
builder.Services.AddScoped<TemplateOnboardingService>();

builder.Services
    .AddAuthentication("CarbonBearer")
    .AddScheme<AuthenticationSchemeOptions, CarbonBearerAuthHandler>("CarbonBearer", null);
builder.Services.AddAuthorization();

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
        options.JsonSerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles;
    });

builder.Services.AddOpenApi();

var configuredOrigins = (builder.Configuration["Cors:AllowedOrigins"] ?? "")
    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

var allowedOrigins = configuredOrigins.Length > 0
    ? configuredOrigins
    : new[] { "http://localhost:5173", "http://localhost:4173", "http://127.0.0.1:5173" };

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

var app = builder.Build();

app.UseMiddleware<GlobalExceptionMiddleware>();
app.UseCors();
app.UseAuthentication();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapGet("/api/health", () => Results.Ok(new { status = "healthy", product = "Carbon Learning OS", timestampUtc = DateTime.UtcNow }));
app.MapControllers();

if (!string.Equals(app.Configuration["SkipDatabaseInitialization"], "true", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<CarbonDbContext>();
    if (db.Database.IsRelational())
    {
        await db.Database.MigrateAsync();
    }
    else
    {
        await db.Database.EnsureCreatedAsync();
    }
    await DatabaseSeeder.SeedAsync(db);
}

app.Run();

public partial class Program { }
