using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Logit.Api.Migrations.Postgres
{
    /// <inheritdoc />
    public partial class PackagesWithoutCards : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Billing",
                table: "CoachPackages",
                type: "text",
                nullable: false,
                defaultValue: "card");

            migrationBuilder.AddColumn<string>(
                name: "PayNote",
                table: "CoachPackages",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Billing",
                table: "CoachOffers",
                type: "text",
                nullable: false,
                defaultValue: "card");

            migrationBuilder.AddColumn<string>(
                name: "PayNote",
                table: "CoachOffers",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Billing",
                table: "CoachClientPayments",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PayNote",
                table: "CoachClientPayments",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "Weeks",
                table: "CoachClientPayments",
                type: "integer",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Billing",
                table: "CoachPackages");

            migrationBuilder.DropColumn(
                name: "PayNote",
                table: "CoachPackages");

            migrationBuilder.DropColumn(
                name: "Billing",
                table: "CoachOffers");

            migrationBuilder.DropColumn(
                name: "PayNote",
                table: "CoachOffers");

            migrationBuilder.DropColumn(
                name: "Billing",
                table: "CoachClientPayments");

            migrationBuilder.DropColumn(
                name: "PayNote",
                table: "CoachClientPayments");

            migrationBuilder.DropColumn(
                name: "Weeks",
                table: "CoachClientPayments");
        }
    }
}
