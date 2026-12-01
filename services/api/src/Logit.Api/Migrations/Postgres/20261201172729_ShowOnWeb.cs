using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Logit.Api.Migrations.Postgres
{
    /// <inheritdoc />
    public partial class ShowOnWeb : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "ShowOnWeb",
                table: "Users",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            // Public accounts keep the web profile they had: until now public meant public on the web too.
            migrationBuilder.Sql(@"UPDATE ""Users"" SET ""ShowOnWeb"" = TRUE WHERE ""IsPrivate"" = FALSE;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ShowOnWeb",
                table: "Users");
        }
    }
}
