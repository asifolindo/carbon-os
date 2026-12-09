using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace CarbonOS.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddMultiUserAuthAndTenantIsolation : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Topics_Slug",
                table: "Topics");

            migrationBuilder.DropIndex(
                name: "IX_Technologies_Slug",
                table: "Technologies");

            migrationBuilder.DropIndex(
                name: "IX_Sectors_Name",
                table: "Sectors");

            migrationBuilder.DropIndex(
                name: "IX_Sectors_Slug",
                table: "Sectors");

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "UserSettings",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "Topics",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "TopicRelationships",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "Technologies",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "SubjectModules",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "StudySessions",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "Sectors",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "RevisionSchedules",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "RevisionRecords",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "Resources",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "Projects",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "PracticeRecords",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "PracticePrompts",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "Milestones",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "LearningPaths",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "LearningGoals",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "LearningChangelogs",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "JournalEntries",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "DoubtRecords",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "CodeSnippets",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.AddColumn<int>(
                name: "UserId",
                table: "ActiveTimerStates",
                type: "int",
                nullable: false,
                defaultValue: 1);

            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Email = table.Column<string>(type: "nvarchar(180)", maxLength: 180, nullable: false),
                    DisplayName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    PasswordHash = table.Column<string>(type: "nvarchar(300)", maxLength: 300, nullable: false),
                    ActiveTemplate = table.Column<string>(type: "nvarchar(60)", maxLength: 60, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_UserSettings_UserId",
                table: "UserSettings",
                column: "UserId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Topics_UserId_Slug",
                table: "Topics",
                columns: new[] { "UserId", "Slug" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Technologies_UserId_Slug",
                table: "Technologies",
                columns: new[] { "UserId", "Slug" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Sectors_UserId_Name",
                table: "Sectors",
                columns: new[] { "UserId", "Name" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Sectors_UserId_Slug",
                table: "Sectors",
                columns: new[] { "UserId", "Slug" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ActiveTimerStates_UserId",
                table: "ActiveTimerStates",
                column: "UserId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_Email",
                table: "Users",
                column: "Email",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Users");

            migrationBuilder.DropIndex(
                name: "IX_UserSettings_UserId",
                table: "UserSettings");

            migrationBuilder.DropIndex(
                name: "IX_Topics_UserId_Slug",
                table: "Topics");

            migrationBuilder.DropIndex(
                name: "IX_Technologies_UserId_Slug",
                table: "Technologies");

            migrationBuilder.DropIndex(
                name: "IX_Sectors_UserId_Name",
                table: "Sectors");

            migrationBuilder.DropIndex(
                name: "IX_Sectors_UserId_Slug",
                table: "Sectors");

            migrationBuilder.DropIndex(
                name: "IX_ActiveTimerStates_UserId",
                table: "ActiveTimerStates");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "UserSettings");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Topics");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "TopicRelationships");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Technologies");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "SubjectModules");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "StudySessions");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Sectors");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "RevisionSchedules");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "RevisionRecords");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Resources");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Projects");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "PracticeRecords");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "PracticePrompts");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "Milestones");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "LearningPaths");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "LearningGoals");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "LearningChangelogs");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "JournalEntries");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "DoubtRecords");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "CodeSnippets");

            migrationBuilder.DropColumn(
                name: "UserId",
                table: "ActiveTimerStates");

            migrationBuilder.CreateIndex(
                name: "IX_Topics_Slug",
                table: "Topics",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Technologies_Slug",
                table: "Technologies",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Sectors_Name",
                table: "Sectors",
                column: "Name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Sectors_Slug",
                table: "Sectors",
                column: "Slug",
                unique: true);
        }
    }
}
