using System.Security.Claims;
using Logit.Api.Data;
using Logit.Api.Data.Entities;
using Logit.Api.Features.Coach;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Features.Plans;

/// A coach's suggested changes to a client's own plans (docs/plan-editor.md): the coach suggests when the client
/// lets them ("suggest", the default, or "change"); the client sees what's waiting and uses it or turns it down.
public static class PlanSuggestionEndpoints
{
    public static void MapPlanSuggestionEndpoints(this IEndpointRouteBuilder app)
    {
        var coach = app.MapGroup("/coach/clients/{clientId:guid}/plan-suggestions").WithTags("Plans").RequireAuthorization();
        coach.MapPost("", Suggest);
        var mine = app.MapGroup("/plans/suggestions").WithTags("Plans").RequireAuthorization();
        mine.MapGet("", Waiting);
        mine.MapPost("/{id:guid}/answer", Answer);
    }

    public record SuggestBody(string PlanId, string BlockId, int Week, string Text, string? Note);
    public record AnswerBody(bool Accept);

    private static async Task<IResult> Suggest(Guid clientId, [FromBody] SuggestBody body, ClaimsPrincipal caller, AppDbContext db)
    {
        var coachId = caller.GetUserId();
        var relationship = await CoachAccess.ActiveRelationship(db, coachId, clientId);
        if (relationship is null) return Results.Forbid();
        if (relationship.PlansAccess is not ("suggest" or "change"))
            return Results.Json(new { error = "The client doesn't take suggestions on their plans.", code = "not_allowed" }, statusCode: StatusCodes.Status403Forbidden);
        var text = body.Text?.Trim() ?? "";
        if (text.Length is 0 or > 300 || string.IsNullOrWhiteSpace(body.PlanId) || string.IsNullOrWhiteSpace(body.BlockId) || body.Week < 1)
            return Results.BadRequest(new { error = "Say which week and what to change." });
        var note = body.Note?.Trim();
        var s = new PlanSuggestion
        {
            ClientId = clientId, CoachId = coachId, PlanId = body.PlanId, BlockId = body.BlockId, Week = body.Week,
            Text = text, Note = string.IsNullOrEmpty(note) ? null : note[..Math.Min(note.Length, 1000)],
        };
        db.PlanSuggestions.Add(s);
        await db.SaveChangesAsync();
        return Results.Ok(new { id = s.Id });
    }

    /// The client's suggestions still waiting, newest first, with who suggested them.
    private static async Task<IResult> Waiting(ClaimsPrincipal caller, AppDbContext db)
    {
        var me = caller.GetUserId();
        var rows = await db.PlanSuggestions.AsNoTracking()
            .Where(s => s.ClientId == me && s.Status == "pending")
            .OrderByDescending(s => s.CreatedAt).Take(50)
            .Join(db.Users, s => s.CoachId, u => u.Id, (s, u) => new { s.Id, s.CoachId, coachName = u.DisplayName, s.PlanId, s.BlockId, s.Week, s.Text, s.Note, s.CreatedAt })
            .ToListAsync();
        return Results.Ok(new { suggestions = rows });
    }

    /// Used or turned down. The app changes the plan itself when it's used (it holds the plan).
    private static async Task<IResult> Answer(Guid id, [FromBody] AnswerBody body, ClaimsPrincipal caller, AppDbContext db)
    {
        var s = await db.PlanSuggestions.FirstOrDefaultAsync(x => x.Id == id && x.ClientId == caller.GetUserId());
        if (s is null) return Results.NotFound();
        if (s.Status != "pending") return Results.Ok(new { status = s.Status });
        s.Status = body.Accept ? "accepted" : "declined";
        s.AnsweredAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Results.Ok(new { status = s.Status });
    }
}
