using System.Text.Json.Nodes;
using Logit.Api.Data;
using Logit.Api.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Features.Coach;

/// The forms a new client gets when they take a spot (canvas J3, J4): the coach's start-up form
/// (filled in once) and any shared check-in set to "start them with". Each becomes the client's
/// own copy that follows the shared form (core domain/Checkin.ts copyForClient). Forms are kept
/// as the apps' JSON, so this edits the JSON rather than a typed model.
public static class CoachForms
{
    public static async Task StartAsync(AppDbContext db, CoachClientRelationship rel, DateTime now, CancellationToken ct = default)
    {
        var templates = await db.CheckinSchedules.AsNoTracking()
            .Where(s => s.CoachId == rel.CoachId && s.RecipientUserId == null && s.DeletedAtMs == null)
            .ToListAsync(ct);
        if (templates.Count == 0) return;
        var copies = await db.CheckinSchedules.AsNoTracking()
            .Where(s => s.CoachId == rel.CoachId && s.RecipientUserId == rel.ClientId && s.DeletedAtMs == null)
            .Select(s => s.DataJson).ToListAsync(ct);
        var already = copies.Select(j => Parse(j)?["sourceId"]?.GetValue<string>()).Where(x => x is not null).ToHashSet();
        var ms = new DateTimeOffset(DateTime.SpecifyKind(now, DateTimeKind.Utc)).ToUnixTimeMilliseconds();

        foreach (var t in templates)
        {
            var form = Parse(t.DataJson);
            if (form is null || form["archived"]?.GetValue<bool>() == true) continue;
            var startup = form["kind"]?.GetValue<string>() == "startup";
            if (!startup && form["autoStart"]?.GetValue<bool>() != true) continue;
            if (already.Contains(t.ScheduleId)) continue;

            var id = "ckin_" + Guid.NewGuid().ToString("N")[..21];
            form["id"] = id;
            form["sourceId"] = t.ScheduleId;
            form["own"] = false;
            form.Remove("autoStart");
            if (startup) form["cadence"] = "manual";
            form["anchorMs"] = ms;
            form["createdAtMs"] = ms;
            form["updatedAtMs"] = ms;
            db.CheckinSchedules.Add(new CheckinSchedule
            {
                ScheduleId = id,
                CoachId = rel.CoachId,
                RecipientUserId = rel.ClientId,
                RelationshipId = rel.Id,
                UpdatedAtMs = ms,
                DataJson = form.ToJsonString(),
                SyncedAt = now,
            });
        }
    }

    /// The program on the link they came through (round 30, B1): their own copy of it from the
    /// link's start, as the web's Assign makes one (core CoachProgram.ts copyProgramForClient).
    /// Called once, when coaching starts; the caller saves. The copy carries the coach's own
    /// how-tos for its exercises (core howTo.ts howTosForProgram), so "Before your first session"
    /// has them at once.
    /// shortcut: how-tos from the coach's installed packs aren't added (only the web can read a pack); they reach the copy on the coach's next how-to change.
    public static async Task StartLinkProgramAsync(AppDbContext db, CoachClientRelationship rel, DateTime now, string? timeZone = null, CancellationToken ct = default)
    {
        if (rel.InviteLinkId is not { } linkId) return;
        var link = await db.CoachInviteLinks.AsNoTracking().FirstOrDefaultAsync(l => l.Id == linkId, ct);
        if (link?.ProgramId is not { } programId) return;
        var template = await db.CoachPrograms.AsNoTracking().FirstOrDefaultAsync(p =>
            p.CoachId == rel.CoachId && p.ProgramId == programId && p.RecipientUserId == null && p.DeletedAtMs == null, ct);
        if (template is null || Parse(template.DataJson) is not { } program || program["archived"]?.GetValue<bool>() == true) return;

        timeZone ??= await db.PushSettings.Where(s => s.UserId == rel.ClientId).Select(s => s.TimeZone).FirstOrDefaultAsync(ct);
        var ms = new DateTimeOffset(DateTime.SpecifyKind(now, DateTimeKind.Utc)).ToUnixTimeMilliseconds();
        var id = "cprog_" + Guid.NewGuid().ToString("N")[..21];
        var copy = (JsonObject)program.DeepClone();
        foreach (var k in new[] { "startDateMs", "clientStartedAtMs", "libraryBase", "sourceProgramId", "coachId" }) copy.Remove(k);
        var lib = new JsonObject();
        foreach (var k in new[] { "name", "description", "lengthWeeks", "rule", "weeks", "updatedAtMs" })
            if (program[k] is { } v) lib[k] = v.DeepClone();
        copy["id"] = id;
        copy["sourceProgramId"] = programId;
        copy["libraryBase"] = lib;
        copy["archived"] = false;
        copy["createdAtMs"] = ms;
        copy["updatedAtMs"] = ms;
        copy["startMode"] = "fixed-date";
        copy["startDateMs"] = ProgramStartMs(link, now, timeZone);
        copy.Remove("howtos");
        var howTosJson = await db.Users.Where(u => u.Id == rel.CoachId).Select(u => u.CoachHowTosJson).FirstOrDefaultAsync(ct);
        if (HowTosFor(program, howTosJson) is { Count: > 0 } howTos) copy["howtos"] = howTos;
        db.CoachPrograms.Add(new CoachProgram
        {
            ProgramId = id,
            CoachId = rel.CoachId,
            RecipientUserId = rel.ClientId,
            RelationshipId = rel.Id,
            UpdatedAtMs = ms,
            DataJson = copy.ToJsonString(),
            SyncedAt = now,
        });
        db.Notifications.Add(new Notification { UserId = rel.ClientId, ActorId = rel.CoachId, Type = NotificationType.CoachProgram, CreatedAt = now });
    }

    /// Week 1, day 1 for someone joining now: local midnight, in their time zone, of the day they
    /// join, the Monday after (that day when it's a Monday), or the link's date once it's ahead.
    public static long ProgramStartMs(CoachInviteLink link, DateTime nowUtc, string? timeZone)
    {
        var zone = timeZone is { Length: > 0 } z && TimeZoneInfo.TryFindSystemTimeZoneById(z, out var found) ? found : TimeZoneInfo.Utc;
        var today = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(nowUtc, DateTimeKind.Utc), zone).Date;
        var day = link.ProgramStart switch
        {
            "monday" => today.AddDays(((int)DayOfWeek.Monday - (int)today.DayOfWeek + 7) % 7),
            "date" when link.ProgramStartsOn is { } d && d.Date > today => d.Date,
            _ => today,
        };
        return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(day, DateTimeKind.Unspecified), zone)).ToUnixTimeMilliseconds();
    }

    /// The coach's how-tos for the exercises a program uses, as the apps keep them on a client's copy.
    private static JsonArray HowTosFor(JsonObject program, string? howTosJson)
    {
        var used = new HashSet<string>();
        foreach (var week in program["weeks"] as JsonArray ?? [])
            foreach (var day in week?["days"] as JsonArray ?? [])
                foreach (var block in day?["blocks"] as JsonArray ?? [])
                    if (block is JsonObject b && Text(b["type"]) == "strength" && Text(b["exerciseName"]) is { } name)
                        used.Add(name.Trim().ToLowerInvariant());
        var mine = new JsonArray();
        JsonArray? all = null;
        try { all = string.IsNullOrEmpty(howTosJson) ? null : JsonNode.Parse(howTosJson) as JsonArray; }
        catch (System.Text.Json.JsonException) { }
        foreach (var h in all ?? [])
            if (h is JsonObject o && Text(o["exerciseName"]) is { } name && used.Contains(name.Trim().ToLowerInvariant()))
                mine.Add(o.DeepClone());
        return mine;
    }

    private static string? Text(JsonNode? n) => n is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;

    private static JsonObject? Parse(string json)
    {
        try { return JsonNode.Parse(json) as JsonObject; }
        catch (System.Text.Json.JsonException) { return null; }
    }
}
