using System.Security.Claims;
using System.Text.Json;
using Logit.Api.Data;
using Logit.Api.Data.Entities;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Features.Social;

/// Friends' workouts (round 30, call H): a friend's finished workouts on their profile and in
/// the feed, with a cheer (one per person per workout). Read from the workouts the owner's
/// phone backs up; who sees them is Privacy.CanSeeWorkoutsAsync. Friends get a summary only.
public static class WorkoutEndpoints
{
    public static void MapWorkoutEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/users/{username}/workouts", List).WithTags("Social").RequireAuthorization();
        app.MapPost("/workouts/{id:guid}/cheer", Cheer).WithTags("Social").RequireAuthorization().RequireRateLimiting("social-write");
    }

    /// A lift (top set: Weight × Reps) or a weighted push or carry (Weight × DistanceM, or its time).
    public record ExerciseDto(string Name, int Sets, double? Weight, int? Reps, double? DistanceM = null);

    /// `SessionId` is the phone's id for it, which a post sharing the workout also carries.
    /// `Cheers` is the count, for the owner only (as with story cheers); `CanCheer` follows the
    /// owner's "Cheers and replies".
    public record WorkoutDto(
        Guid Id, string Username, string DisplayName, string? AvatarUrl,
        string? Name, long AtMs, long Duration, IReadOnlyList<ExerciseDto> Exercises,
        bool Cheered, bool CanCheer, int? Cheers, string SessionId = "");

    public record Summary(string? Name, long AtMs, long Duration, List<ExerciseDto> Exercises);

    /// What friends see of a workout: its name, when, how long, and per lift the working sets and
    /// the heaviest one. Notes, effort, places and plans stay with the owner. Null when it isn't
    /// finished or can't be read.
    public static Summary? Summarise(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var r = doc.RootElement;
            if (r.ValueKind != JsonValueKind.Object || Num(r, "endedAtMs") is not > 0) return null;
            var end = (long)Num(r, "endedAtMs");
            var start = (long)Num(r, "startedAtMs");
            var name = Str(r, "name") ?? (r.TryGetProperty("source", out var src) && src.ValueKind == JsonValueKind.Object ? Str(src, "dayName") : null) ?? Str(r, "autoTitle");
            var exercises = new List<ExerciseDto>();
            if (r.TryGetProperty("blocks", out var blocks) && blocks.ValueKind == JsonValueKind.Array)
            {
                foreach (var b in blocks.EnumerateArray().Where(b => b.ValueKind == JsonValueKind.Object && Str(b, "type") is "strength" or "cardio").OrderBy(b => Num(b, "orderIndex")))
                {
                    if (!b.TryGetProperty("data", out var d) || d.ValueKind != JsonValueKind.Object) continue;
                    if (Str(b, "type") == "cardio")
                    {
                        // A weighted push or carry (Sled Push 40 kg × 20 m) is a set; running and rowing stay out.
                        var loaded = d.TryGetProperty("intervals", out var ivs) && ivs.ValueKind == JsonValueKind.Array
                            ? ivs.EnumerateArray().Where(i => i.ValueKind == JsonValueKind.Object && Num(i, "weightKg") > 0 && (Num(i, "distanceM") > 0 || Num(i, "durationMs") > 0)).ToList()
                            : [];
                        if (loaded.Count == 0) continue;
                        var heaviest = loaded.MaxBy(i => Num(i, "weightKg"))!;
                        exercises.Add(new(Str(d, "activityName") ?? "Cardio", loaded.Count, Num(heaviest, "weightKg"), null, Num(heaviest, "distanceM") > 0 ? Num(heaviest, "distanceM") : null));
                        continue;
                    }
                    // Working sets that were done: not warm-ups, not planned sets left at 0.
                    var sets = d.TryGetProperty("sets", out var ss) && ss.ValueKind == JsonValueKind.Array
                        ? ss.EnumerateArray().Where(s => s.ValueKind == JsonValueKind.Object && Str(s, "setType") != "warmup"
                            && (Num(s, "reps") > 0 || (s.TryGetProperty("completed", out var c) && c.ValueKind == JsonValueKind.True))).ToList()
                        : [];
                    if (sets.Count == 0) continue;
                    var top = sets.MaxBy(s => Num(s, "weight"));
                    var weight = Num(top, "weight");
                    var reps = (int)Num(top, "reps");
                    exercises.Add(new(Str(d, "exerciseName") ?? "Exercise", sets.Count, weight > 0 ? weight : null, reps > 0 ? reps : null));
                }
            }
            return new(name, end, start > 0 && start < end ? end - start : 0, exercises);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static string? Str(JsonElement e, string key) =>
        e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s ? s : null;

    private static double Num(JsonElement e, string key) =>
        e.TryGetProperty(key, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : 0;

    private static async Task<IResult> List(string username, ClaimsPrincipal caller, AppDbContext db, [FromQuery] long? before = null, [FromQuery] int limit = 20)
    {
        var me = caller.GetUserId();
        var owner = await db.Users.FirstOrDefaultAsync(u => u.Username == username.ToLowerInvariant());
        if (owner is null) return Results.NotFound();
        if (!await db.CanSeeWorkoutsAsync(me, owner))
            return Results.Json(new { error = "Their workouts aren't shown to you.", code = "hidden" }, statusCode: StatusCodes.Status403Forbidden);

        limit = Math.Clamp(limit, 1, 50);
        var q = db.SyncedWorkoutSessions.Include(s => s.User).Where(s => s.UserId == owner.Id && s.DeletedAtMs == null);
        if (before is { } b) q = q.Where(s => s.StartedAtMs < b);
        var rows = await q.OrderByDescending(s => s.StartedAtMs).Take(limit + 1).ToListAsync();
        var workouts = await DtosAsync(db, me, rows.Take(limit).ToList());
        return Results.Ok(new { workouts, nextBefore = rows.Count > limit ? rows[limit - 1].StartedAtMs : (long?)null });
    }

    /// Workouts of the accounts the caller follows (who haven't chosen Only me) from the same
    /// stretch of time as a feed page, newest first; the app slots them in by time like forum cards.
    public static async Task<List<WorkoutDto>> FeedAsync(AppDbContext db, Guid me, List<Guid> followed, List<Guid> blocked, DateTime? after, DateTime? before)
    {
        var q = db.SyncedWorkoutSessions.Include(s => s.User).Where(s => s.DeletedAtMs == null && s.UserId != me
            && followed.Contains(s.UserId) && !blocked.Contains(s.UserId)
            && s.User.ShowWorkouts != ShowWorkouts.OnlyMe && !s.User.IsSample);
        if (after is { } a) { var ms = new DateTimeOffset(a).ToUnixTimeMilliseconds(); q = q.Where(s => s.StartedAtMs >= ms); }
        if (before is { } b) { var ms = new DateTimeOffset(b).ToUnixTimeMilliseconds(); q = q.Where(s => s.StartedAtMs < ms); }
        return await DtosAsync(db, me, await q.OrderByDescending(s => s.StartedAtMs).Take(20).ToListAsync());
    }

    private static async Task<List<WorkoutDto>> DtosAsync(AppDbContext db, Guid me, List<SyncedWorkoutSession> rows)
    {
        var ids = rows.Select(r => r.Id).ToList();
        var cheered = (await db.WorkoutCheers.Where(c => c.UserId == me && ids.Contains(c.SessionId)).Select(c => c.SessionId).ToListAsync()).ToHashSet();
        var mine = rows.Where(r => r.UserId == me).Select(r => r.Id).ToList();
        var counts = mine.Count == 0 ? [] : await db.WorkoutCheers.Where(c => mine.Contains(c.SessionId))
            .GroupBy(c => c.SessionId).Select(g => new { g.Key, N = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.N);
        var canCheer = new Dictionary<Guid, bool>();
        foreach (var owner in rows.Select(r => r.User).DistinctBy(u => u.Id))
            canCheer[owner.Id] = owner.Id != me && await StoryEndpoints.MayReplyAsync(db, owner, me);

        var list = new List<WorkoutDto>();
        foreach (var r in rows)
        {
            if (Summarise(r.DataJson) is not { } s) continue;
            list.Add(new(r.Id, r.User.Username, r.User.DisplayName, r.User.AvatarUrl, s.Name, s.AtMs, s.Duration, s.Exercises,
                cheered.Contains(r.Id), canCheer[r.UserId], r.UserId == me ? counts.GetValueOrDefault(r.Id) : null, r.ClientId));
        }
        return list;
    }

    /// Once per person per workout (a second tap changes nothing), and only by someone who may
    /// see it and whom the owner's "Cheers and replies" lets through.
    private static async Task<IResult> Cheer(Guid id, ClaimsPrincipal caller, AppDbContext db, TimeProvider clock)
    {
        var me = caller.GetUserId();
        var session = await db.SyncedWorkoutSessions.Include(s => s.User).FirstOrDefaultAsync(s => s.Id == id && s.DeletedAtMs == null);
        if (session is null || session.UserId == me || !await db.CanSeeWorkoutsAsync(me, session.User)) return Results.NotFound();
        if (!await StoryEndpoints.MayReplyAsync(db, session.User, me))
            return Results.Json(new { error = "They've turned cheers off." }, statusCode: StatusCodes.Status403Forbidden);
        if (await db.WorkoutCheers.AnyAsync(c => c.SessionId == id && c.UserId == me)) return Results.NoContent();

        var now = clock.GetUtcNow().UtcDateTime;
        db.WorkoutCheers.Add(new WorkoutCheer { SessionId = id, UserId = me, CreatedAt = now });
        db.Notifications.Add(new Notification { UserId = session.UserId, ActorId = me, Type = NotificationType.WorkoutCheer, SessionId = id, CreatedAt = now });
        await db.SaveChangesAsync();
        return Results.NoContent();
    }
}
