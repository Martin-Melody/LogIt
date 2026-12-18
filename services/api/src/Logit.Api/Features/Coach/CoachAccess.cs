using Logit.Api.Data;
using Logit.Api.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Infrastructure.Internal;

namespace Logit.Api.Features.Coach;

/// The kinds of client data a client can share with (or hide from) a coach.
public enum ShareArea { Workouts, Nutrition, Bodyweight, Habits, Checkins, Plans }

/// What a client shares with one coach. Sent by the client when accepting, asking through a
/// link, or changing it in My coach; shown to the coach so the UI can say "Not shared".
public record SharingDto(bool Workouts, bool Nutrition, bool Bodyweight, bool Habits, bool Checkins, bool? PastTraining = null, string? Plans = null)
{
    public static readonly SharingDto All = new(true, true, true, true, true, true, "suggest");
    public static readonly string[] PlanLevels = ["none", "see", "suggest", "change"];
}

/// The one place that decides what a coach may read of a client's data. Every coach read
/// (the ?clientId= sync pulls, the roster, the check-in inbox) goes through here.
public static class CoachAccess
{
    public static bool Shares(this CoachClientRelationship r, ShareArea area) => area switch
    {
        ShareArea.Workouts => r.ShareWorkouts,
        ShareArea.Nutrition => r.ShareNutrition,
        ShareArea.Bodyweight => r.ShareBodyweight,
        ShareArea.Habits => r.ShareHabits,
        ShareArea.Checkins => r.ShareCheckins,
        ShareArea.Plans => r.PlansAccess != "none",
        _ => false,
    };

    public static SharingDto ToSharingDto(this CoachClientRelationship r) =>
        new(r.ShareWorkouts, r.ShareNutrition, r.ShareBodyweight, r.ShareHabits, r.ShareCheckins, r.WorkoutsSinceMs is null, r.PlansAccess);

    public static void ApplySharing(this CoachClientRelationship r, SharingDto s)
    {
        r.ShareWorkouts = s.Workouts;
        r.ShareNutrition = s.Nutrition;
        r.ShareBodyweight = s.Bodyweight;
        r.ShareHabits = s.Habits;
        r.ShareCheckins = s.Checkins;
        // Older apps don't send Plans: what the client chose stays.
        if (s.Plans is { } p && SharingDto.PlanLevels.Contains(p)) r.PlansAccess = p;
        // Training from before (canvas SP3): off hides workouts from before now; on shows them again.
        if (s.PastTraining == false && r.WorkoutsSinceMs is null) r.WorkoutsSinceMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        else if (s.PastTraining == true) r.WorkoutsSinceMs = null;
    }

    /// The earliest workout this coach may see of a client (null = all of them).
    public static async Task<long?> WorkoutsSince(AppDbContext db, Guid coachId, Guid clientId) =>
        (await ActiveRelationship(db, coachId, clientId))?.WorkoutsSinceMs;

    /// Only while the coach can still coach, exactly where RequireCoaching() lets them in (Studio, any account on a
    /// self-hosted server, or a Free coach with nobody but their own sample clients): a coach who dropped to a lower
    /// plan keeps the relationship but reads nothing, as on the /coach routes.
    public static async Task<CoachClientRelationship?> ActiveRelationship(
        AppDbContext db, Guid coachId, Guid clientId)
    {
        var rel = await db.CoachClientRelationships.AsNoTracking().Include(r => r.Coach).FirstOrDefaultAsync(r =>
            r.CoachId == coachId && r.ClientId == clientId && r.Status == CoachClientStatus.Active);
        if (rel is null) return null;
        // Settings come from the app's services; a bare context (some tests) has none and counts as hosted.
        var config = db.GetService<IDbContextOptions>().FindExtension<CoreOptionsExtension>()?.ApplicationServiceProvider?.GetService<IConfiguration>();
        var canCoach = rel.Coach.Tier == UserTier.Studio || config?.GetValue<bool>("Deployment:SelfHosted") == true
            || await EndpointTierExtensions.CoachesOnlySamples(db, coachId);
        return canCoach ? rel : null;
    }

    /// 403 body for data the client keeps private, so the UI can tell it from other errors.
    public static IResult NotShared() =>
        Results.Json(new { error = "The client doesn't share this with you.", code = "not_shared" },
            statusCode: StatusCodes.Status403Forbidden);
}
