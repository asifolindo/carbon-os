using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using CarbonOS.Api.Data;
using CarbonOS.Api.Models.Entities;
using CarbonOS.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CarbonOS.Api.Controllers;

public record AuthUserDto(int Id, string Email, string DisplayName, string ActiveTemplate, int TopicCount);

public record AuthResponseDto(string Token, AuthUserDto User);

public class RegisterRequest
{
    [Required, EmailAddress, MaxLength(180)]
    public string Email { get; set; } = string.Empty;

    [Required, MinLength(6), MaxLength(100)]
    public string Password { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string DisplayName { get; set; } = string.Empty;

    [MaxLength(60)]
    public string Template { get; set; } = "dotnet-fullstack";
}

public class LoginRequest
{
    [Required, EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;
}

public class ApplyTemplateRequest
{
    [Required, MaxLength(60)]
    public string Template { get; set; } = "dotnet-fullstack";
}

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly CarbonDbContext _db;
    private readonly CarbonTokenService _tokens;
    private readonly TemplateOnboardingService _onboarding;

    public AuthController(
        CarbonDbContext db,
        CarbonTokenService tokens,
        TemplateOnboardingService onboarding)
    {
        _db = db;
        _tokens = tokens;
        _onboarding = onboarding;
    }

    [AllowAnonymous]
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponseDto>> Register([FromBody] RegisterRequest request)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email == normalizedEmail))
        {
            return Conflict(new { title = "Account already exists", detail = "An account with this email already exists. Please sign in instead." });
        }

        var user = new AppUser
        {
            Email = normalizedEmail,
            DisplayName = request.DisplayName.Trim(),
            PasswordHash = PasswordHasherUtil.HashPassword(request.Password),
            ActiveTemplate = string.IsNullOrWhiteSpace(request.Template) ? "dotnet-fullstack" : request.Template.Trim().ToLowerInvariant(),
            CreatedAtUtc = DateTime.UtcNow
        };
        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        // Provision clean user settings & timer state
        _db.UserSettings.Add(new UserSettings { UserId = user.Id });
        _db.ActiveTimerStates.Add(new ActiveTimerState { UserId = user.Id });
        await _db.SaveChangesAsync();

        await _onboarding.SeedTemplateForUserAsync(user.Id, user.ActiveTemplate);

        var topicCount = await _db.Topics.IgnoreQueryFilters().CountAsync(t => t.UserId == user.Id && !t.IsArchived);
        var token = _tokens.IssueToken(user.Id, user.Email, user.DisplayName);
        return Created($"api/auth/me", new AuthResponseDto(token, new AuthUserDto(user.Id, user.Email, user.DisplayName, user.ActiveTemplate, topicCount)));
    }

    [AllowAnonymous]
    [HttpPost("login")]
    public async Task<ActionResult<AuthResponseDto>> Login([FromBody] LoginRequest request)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == normalizedEmail);
        if (user == null || !PasswordHasherUtil.VerifyPassword(request.Password, user.PasswordHash))
        {
            return Unauthorized(new { title = "Invalid credentials", detail = "Incorrect email or password." });
        }

        var topicCount = await _db.Topics.IgnoreQueryFilters().CountAsync(t => t.UserId == user.Id && !t.IsArchived);
        var token = _tokens.IssueToken(user.Id, user.Email, user.DisplayName);
        return Ok(new AuthResponseDto(token, new AuthUserDto(user.Id, user.Email, user.DisplayName, user.ActiveTemplate, topicCount)));
    }

    [AllowAnonymous]
    [HttpPost("demo")]
    public async Task<ActionResult<AuthResponseDto>> LoginDemoWorkspace()
    {
        var demoUser = await _db.Users.OrderBy(u => u.Id).FirstOrDefaultAsync();
        if (demoUser == null)
        {
            return NotFound(new { detail = "Demo workspace has not been initialized." });
        }

        var topicCount = await _db.Topics.IgnoreQueryFilters().CountAsync(t => t.UserId == demoUser.Id && !t.IsArchived);
        var token = _tokens.IssueToken(demoUser.Id, demoUser.Email, demoUser.DisplayName);
        return Ok(new AuthResponseDto(token, new AuthUserDto(demoUser.Id, demoUser.Email, demoUser.DisplayName, demoUser.ActiveTemplate, topicCount)));
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<AuthUserDto>> Me()
    {
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(claim, out var userId))
        {
            return Unauthorized();
        }
        var user = await _db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null) return Unauthorized();

        var topicCount = await _db.Topics.IgnoreQueryFilters().CountAsync(t => t.UserId == user.Id && !t.IsArchived);
        return Ok(new AuthUserDto(user.Id, user.Email, user.DisplayName, user.ActiveTemplate, topicCount));
    }

    [Authorize]
    [HttpPost("onboarding")]
    public async Task<ActionResult<AuthUserDto>> ApplyStarterTemplate([FromBody] ApplyTemplateRequest request)
    {
        var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(claim, out var userId))
        {
            return Unauthorized();
        }
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null) return Unauthorized();

        var existingCount = await _db.Topics.IgnoreQueryFilters().CountAsync(t => t.UserId == user.Id);
        if (existingCount == 0)
        {
            await _onboarding.SeedTemplateForUserAsync(user.Id, request.Template);
            user.ActiveTemplate = request.Template;
            await _db.SaveChangesAsync();
        }

        var topicCount = await _db.Topics.IgnoreQueryFilters().CountAsync(t => t.UserId == user.Id && !t.IsArchived);
        return Ok(new AuthUserDto(user.Id, user.Email, user.DisplayName, user.ActiveTemplate, topicCount));
    }
}
