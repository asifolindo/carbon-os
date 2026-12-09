using System.ComponentModel.DataAnnotations;

namespace CarbonOS.Api.Models.Entities;

public interface ITenantEntity
{
    int UserId { get; set; }
}

public class AppUser
{
    public int Id { get; set; }

    [Required, MaxLength(180)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string DisplayName { get; set; } = string.Empty;

    [Required, MaxLength(300)]
    public string PasswordHash { get; set; } = string.Empty;

    [MaxLength(60)]
    public string ActiveTemplate { get; set; } = "dotnet-fullstack";

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}
