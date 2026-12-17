using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Logit.Api.Migrations.Postgres
{
    /// <inheritdoc />
    public partial class InviteLinkProgram : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "JoinStraightAway",
                table: "CoachInviteLinks",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<string>(
                name: "ProgramId",
                table: "CoachInviteLinks",
                type: "character varying(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ProgramStart",
                table: "CoachInviteLinks",
                type: "character varying(8)",
                maxLength: 8,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "ProgramStartsOn",
                table: "CoachInviteLinks",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "JoinStraightAway",
                table: "CoachInviteLinks");

            migrationBuilder.DropColumn(
                name: "ProgramId",
                table: "CoachInviteLinks");

            migrationBuilder.DropColumn(
                name: "ProgramStart",
                table: "CoachInviteLinks");

            migrationBuilder.DropColumn(
                name: "ProgramStartsOn",
                table: "CoachInviteLinks");
        }
    }
}
