using System.Text.Json.Serialization;
using CarbonOS.Api.Data;
using CarbonOS.Api.Middleware;
using CarbonOS.Api.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

var rawConnectionString = builder.Configuration["DATABASE_URL"]
    ?? builder.Configuration.GetConnectionString("DefaultConnection")
    ?? "Server=(localdb)\\MSSQLLocalDB;Database=CarbonLearningOS;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True";

static string NormalizePostgresConnectionString(string value)
{
    if (!value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
        !value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
    {
        return value;
    }

    var uri = new Uri(value);
    var userInfo = uri.UserInfo.Split(':', 2);
    var username = Uri.UnescapeDataString(userInfo[0]);
    var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty;
    var database = uri.AbsolutePath.TrimStart('/');
    var port = uri.Port > 0 ? uri.Port : 5432;
    return $"Host={uri.Host};Port={port};Database={database};Username={username};Password={password};SSL Mode=Require;Trust Server Certificate=true";
}

var isPostgres = rawConnectionString.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
    || rawConnectionString.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)
    || rawConnectionString.Contains("Host=", StringComparison.OrdinalIgnoreCase);

var connectionString = isPostgres
    ? NormalizePostgresConnectionString(rawConnectionString)
    : rawConnectionString;

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUserService, HttpContextCurrentUserService>();
builder.Services.AddSingleton<CarbonTokenService>();

builder.Services.AddDbContext<CarbonDbContext>(options =>
{
    if (!options.IsConfigured)
    {
        if (isPostgres)
        {
            options.UseNpgsql(connectionString);
        }
        else
        {
            options.UseSqlServer(connectionString);
        }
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
    if (db.Database.IsRelational() && !isPostgres)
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
