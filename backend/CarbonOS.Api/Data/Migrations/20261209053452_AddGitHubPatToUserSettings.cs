using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonOS.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddGitHubPatToUserSettings : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "GitHubPersonalAccessToken",
                table: "UserSettings",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "GitHubPersonalAccessToken",
                table: "UserSettings");
        }
    }
}
