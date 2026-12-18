using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Logit.Api.Migrations.Postgres
{
    /// <inheritdoc />
    public partial class FriendsWorkouts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ShowWorkouts",
                table: "Users",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            // Accounts that exist before this ships never chose to show workouts: they start on "only you" (2).
            // New accounts get Followers from the entity default.
            migrationBuilder.Sql("UPDATE \"Users\" SET \"ShowWorkouts\" = 2;");

            migrationBuilder.CreateTable(
                name: "WorkoutCheers",
                columns: table => new
                {
                    SessionId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkoutCheers", x => new { x.SessionId, x.UserId });
                    table.ForeignKey(
                        name: "FK_WorkoutCheers_SyncedWorkoutSessions_SessionId",
                        column: x => x.SessionId,
                        principalTable: "SyncedWorkoutSessions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_WorkoutCheers_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_WorkoutCheers_UserId",
                table: "WorkoutCheers",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "WorkoutCheers");

            migrationBuilder.DropColumn(
                name: "ShowWorkouts",
                table: "Users");
        }
    }
}
