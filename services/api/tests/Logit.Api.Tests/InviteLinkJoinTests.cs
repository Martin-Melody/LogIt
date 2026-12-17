using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Logit.Api.Data.Entities;
using Logit.Api.Features.Coach;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Tests;

/// An invite link that carries a program (round 30, B1–B3): joining straight away, the program
/// from the link's start, and paying still coming first.
public class InviteLinkJoinTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _api;
    public InviteLinkJoinTests(ApiFactory api) => _api = api;

    private static async Task<JsonElement> Json(HttpResponseMessage res)
    {
        Assert.True(res.IsSuccessStatusCode, $"{(int)res.StatusCode} {await res.Content.ReadAsStringAsync()}");
        var text = await res.Content.ReadAsStringAsync();
        return text.Length == 0 ? default : JsonDocument.Parse(text).RootElement.Clone();
    }

    /// A coach with a program in their library ("Strength base", 2 weeks).
    private async Task<(HttpClient Coach, Guid CoachId)> CoachWithProgramAsync(string tag)
    {
        var (coach, coachId, _) = await _api.SignUpAsync($"coach_{tag}", UserTier.Studio);
        var program = new
        {
            id = "cprog_base", name = "Strength base", lengthWeeks = 2, startMode = "manual", archived = false, createdAtMs = 1, updatedAtMs = 1,
            weeks = new[] { new { id = "w1", weekNumber = 1, days = Array.Empty<object>() }, new { id = "w2", weekNumber = 2, days = Array.Empty<object>() } },
        };
        await Json(await coach.PostAsJsonAsync("/coach/programs", new { programId = "cprog_base", dataJson = JsonSerializer.Serialize(program), updatedAtMs = 1 }));
        return (coach, coachId);
    }

    private Task<List<CoachProgram>> CopiesAsync(Guid clientId) =>
        _api.WithDbAsync(db => db.CoachPrograms.AsNoTracking().Where(p => p.RecipientUserId == clientId).ToListAsync());

    /// 30.94: a time read back from SQLite went out without its "Z", so apps read UTC as the
    /// viewer's local time ("since 16 Dec" on the 17th).
    [Fact]
    public async Task Times_go_out_marked_as_utc()
    {
        var (coach, _) = await CoachWithProgramAsync("utc");
        var link = await Json(await coach.PostAsJsonAsync("/coach/links", new { name = "Join", joinStraightAway = true }));
        var (client, _, _) = await _api.SignUpAsync("client_utc");
        await Json(await client.PostAsJsonAsync($"/coach/links/code/{link.GetProperty("code").GetString()}/request", new { }));

        var mine = await Json(await client.GetAsync("/coach/coaches"));
        Assert.EndsWith("Z", mine[0].GetProperty("since").GetString());
    }

    [Fact]
    public async Task A_program_from_a_link_comes_with_the_coachs_how_tos_for_its_lifts()
    {
        var (coach, _, _) = await _api.SignUpAsync("coach_howto", UserTier.Studio);
        var day = new { id = "d1", name = "Day 1", blocks = new object[] { new { id = "b1", type = "strength", exerciseName = "Back Squat" }, new { id = "b2", type = "cardio", activity = "Bike" } } };
        var program = new
        {
            id = "cprog_howto", name = "Squat start", lengthWeeks = 1, startMode = "manual", archived = false, createdAtMs = 1, updatedAtMs = 1,
            weeks = new[] { new { id = "w1", weekNumber = 1, days = new[] { day } } },
        };
        await Json(await coach.PostAsJsonAsync("/coach/programs", new { programId = "cprog_howto", dataJson = JsonSerializer.Serialize(program), updatedAtMs = 1 }));
        await Json(await coach.PutAsJsonAsync("/coach/howtos", new
        {
            howTos = new object[]
            {
                new { exerciseName = "back squat", cues = new[] { "Brace first" }, note = "As deep as a flat back allows." },
                new { exerciseName = "Bench Press", cues = new[] { "Feet planted" } },
            },
        }));
        var link = await Json(await coach.PostAsJsonAsync("/coach/links", new { name = "Squat start", joinStraightAway = true, programId = "cprog_howto" }));

        var (client, clientId, _) = await _api.SignUpAsync("client_howto");
        await Json(await client.PostAsJsonAsync($"/coach/links/code/{link.GetProperty("code").GetString()}/request", new { }));

        var data = JsonNode.Parse(Assert.Single(await CopiesAsync(clientId)).DataJson)!;
        var howTo = Assert.Single(data["howtos"]!.AsArray());
        Assert.Equal("back squat", howTo!["exerciseName"]!.GetValue<string>());
        Assert.Equal("Brace first", howTo["cues"]![0]!.GetValue<string>());
        Assert.Equal("As deep as a flat back allows.", howTo["note"]!.GetValue<string>());
    }

    [Fact]
    public async Task Joining_straight_away_coaches_at_once_with_the_program_from_its_date_and_leaves_no_request()
    {
        var (coach, coachId) = await CoachWithProgramAsync("join");
        var startsOn = DateTime.UtcNow.Date.AddDays(10);
        var link = await Json(await coach.PostAsJsonAsync("/coach/links", new
        {
            name = "Invite: Strength base", joinStraightAway = true, programId = "cprog_base", programStart = "date", programStartsOn = startsOn,
        }));
        Assert.Equal("Strength base", link.GetProperty("programName").GetString());
        var code = link.GetProperty("code").GetString()!;

        var (client, clientId, _) = await _api.SignUpAsync("client_join");
        var info = await Json(await client.GetAsync($"/coach/links/code/{code}"));
        Assert.True(info.GetProperty("joinStraightAway").GetBoolean());
        Assert.Equal("Strength base", info.GetProperty("program").GetProperty("name").GetString());
        Assert.Equal(2, info.GetProperty("program").GetProperty("weeks").GetInt32());

        var joined = await Json(await client.PostAsJsonAsync($"/coach/links/code/{code}/request", new { timeZone = "Europe/Dublin" }));
        Assert.Equal("active", joined.GetProperty("status").GetString());

        // Coached now: nothing waiting for the coach or the client.
        var rel = await _api.WithDbAsync(db => db.CoachClientRelationships.AsNoTracking().SingleAsync(r => r.ClientId == clientId));
        Assert.Equal(CoachClientStatus.Active, rel.Status);
        Assert.Null(rel.RequestStage);
        Assert.Equal(0, (await Json(await client.GetAsync("/coach/requests/mine"))).GetProperty("requests").GetArrayLength());
        Assert.Equal(0, (await Json(await coach.GetAsync("/coach/requests"))).GetProperty("requests").GetArrayLength());

        // Their own copy of the program, starting at midnight Dublin time on the link's date.
        var copy = Assert.Single(await CopiesAsync(clientId));
        Assert.Equal(rel.Id, copy.RelationshipId);
        var data = JsonNode.Parse(copy.DataJson)!;
        Assert.Equal("cprog_base", data["sourceProgramId"]!.GetValue<string>());
        Assert.Equal(copy.ProgramId, data["id"]!.GetValue<string>());
        Assert.Equal("fixed-date", data["startMode"]!.GetValue<string>());
        var dublin = TimeZoneInfo.FindSystemTimeZoneById("Europe/Dublin");
        var midnight = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(startsOn, DateTimeKind.Unspecified), dublin)).ToUnixTimeMilliseconds();
        Assert.Equal(midnight, data["startDateMs"]!.GetValue<long>());
        // The phone pulls it like any assigned program.
        Assert.Single((await Json(await client.GetAsync("/coach/programs/assigned?since=0"))).GetProperty("programs").EnumerateArray());
        // The coach is told in the conversation.
        var thread = (await Json(await coach.GetAsync($"/coach/messages?relationshipId={rel.Id}&since=0"))).GetProperty("messages");
        Assert.Equal("joined", thread[thread.GetArrayLength() - 1].GetProperty("kind").GetString());
        Assert.Equal(1, (await Json(await coach.GetAsync("/coach/links"))).GetProperty("links")[0].GetProperty("joined").GetInt32());
    }

    [Fact]
    public async Task A_link_without_join_straight_away_still_asks_and_the_program_comes_when_the_coach_says_yes()
    {
        var (coach, _) = await CoachWithProgramAsync("approve");
        var code = (await Json(await coach.PostAsJsonAsync("/coach/links", new { name = "Bio", programId = "cprog_base", programStart = "join" })))
            .GetProperty("code").GetString()!;
        var (client, clientId, _) = await _api.SignUpAsync("client_approve");
        Assert.False((await Json(await client.GetAsync($"/coach/links/code/{code}"))).GetProperty("joinStraightAway").GetBoolean());

        var asked = await Json(await client.PostAsJsonAsync($"/coach/links/code/{code}/request", new { }));
        Assert.Equal("requested", asked.GetProperty("status").GetString());
        Assert.Empty(await CopiesAsync(clientId));

        await Json(await coach.PostAsync($"/coach/requests/{asked.GetProperty("relationshipId").GetGuid()}/accept", null));
        var copy = Assert.Single(await CopiesAsync(clientId));
        Assert.Equal("fixed-date", JsonNode.Parse(copy.DataJson)!["startMode"]!.GetValue<string>());
    }

    [Fact]
    public async Task A_paid_link_still_needs_paying_before_joining()
    {
        var (coach, coachId) = await CoachWithProgramAsync("paid");
        Guid packageId = Guid.Empty;
        await _api.WithDbAsync(async db =>
        {
            var k = new CoachPackage { CoachId = coachId, Name = "12-week block", AmountCents = 20000, Interval = "once", Weeks = 12 };
            packageId = k.Id;
            db.CoachPackages.Add(k);
            db.CoachPaymentAccounts.Add(new CoachPaymentAccount { CoachId = coachId, StripeAccountId = "acct_paid", CardPaymentsActive = true });
            await db.SaveChangesAsync();
        });
        var code = (await Json(await coach.PostAsJsonAsync("/coach/links", new
        {
            name = "Block", packageId, payAndStart = true, joinStraightAway = true, programId = "cprog_base", programStart = "monday",
        }))).GetProperty("code").GetString()!;

        var (client, clientId, _) = await _api.SignUpAsync("client_paid");
        Assert.False((await Json(await client.GetAsync($"/coach/links/code/{code}"))).GetProperty("joinStraightAway").GetBoolean());
        var res = await client.PostAsJsonAsync($"/coach/links/code/{code}/request", new { });
        Assert.Equal(HttpStatusCode.PaymentRequired, res.StatusCode);
        Assert.Equal(0, await _api.WithDbAsync(db => db.CoachClientRelationships.CountAsync(r => r.ClientId == clientId)));
        Assert.Empty(await CopiesAsync(clientId));
    }

    [Fact]
    public async Task An_open_paid_offer_isnt_skipped_by_a_free_link()
    {
        var (coach, coachId) = await CoachWithProgramAsync("offer");
        Guid packageId = Guid.Empty;
        await _api.WithDbAsync(async db =>
        {
            var k = new CoachPackage { CoachId = coachId, Name = "Monthly", AmountCents = 9000, Interval = "month" };
            packageId = k.Id;
            db.CoachPackages.Add(k);
            db.CoachPaymentAccounts.Add(new CoachPaymentAccount { CoachId = coachId, StripeAccountId = "acct_offer", CardPaymentsActive = true });
            await db.SaveChangesAsync();
        });
        var (client, clientId, clientName) = await _api.SignUpAsync("client_offer");
        await Json(await coach.PostAsJsonAsync($"/coach/clients/{clientName}/invite", new { offer = true, packageId }));
        var code = (await Json(await coach.PostAsJsonAsync("/coach/links", new { name = "Bio", joinStraightAway = true })))
            .GetProperty("code").GetString()!;

        Assert.Equal(HttpStatusCode.PaymentRequired, (await client.PostAsJsonAsync($"/coach/links/code/{code}/request", new { })).StatusCode);
        Assert.Equal(CoachClientStatus.Pending, await _api.WithDbAsync(db => db.CoachClientRelationships.Where(r => r.ClientId == clientId).Select(r => r.Status).SingleAsync()));
    }

    [Fact]
    public async Task Editing_from_an_older_app_keeps_the_program_and_an_empty_one_takes_it_off()
    {
        var (coach, _) = await CoachWithProgramAsync("edit");
        var link = await Json(await coach.PostAsJsonAsync("/coach/links", new { name = "Bio", joinStraightAway = true, programId = "cprog_base", programStart = "monday" }));
        var id = link.GetProperty("id").GetGuid();
        var kept = await Json(await coach.PutAsJsonAsync($"/coach/links/{id}", new { name = "Bio 2", maxUses = (int?)null, packageId = (Guid?)null, payAndStart = false, on = true }));
        Assert.Equal("cprog_base", kept.GetProperty("programId").GetString());
        Assert.Equal("monday", kept.GetProperty("programStart").GetString());
        Assert.True(kept.GetProperty("joinStraightAway").GetBoolean());

        var off = await Json(await coach.PutAsJsonAsync($"/coach/links/{id}", new { name = "Bio 2", payAndStart = false, on = true, programId = "", joinStraightAway = false }));
        Assert.Equal(JsonValueKind.Null, off.GetProperty("programId").ValueKind);
        Assert.False(off.GetProperty("joinStraightAway").GetBoolean());

        Assert.Equal(HttpStatusCode.BadRequest, (await coach.PostAsJsonAsync("/coach/links", new { name = "X", programId = "cprog_nope" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await coach.PostAsJsonAsync("/coach/links", new { name = "X", programId = "cprog_base", programStart = "date" })).StatusCode);
    }

    [Theory]
    [InlineData("join", "2026-12-17")] // a Thursday
    [InlineData("monday", "2026-12-21")]
    [InlineData("date", "2027-01-04")]
    public void The_program_starts_on_their_local_day(string start, string expected)
    {
        var link = new CoachInviteLink { ProgramStart = start, ProgramStartsOn = new DateTime(2027, 1, 4) };
        // 23:30 UTC on Wed 16 Dec is already Thursday in Auckland.
        var ms = CoachForms.ProgramStartMs(link, new DateTime(2026, 12, 16, 23, 30, 0, DateTimeKind.Utc), "Pacific/Auckland");
        var local = TimeZoneInfo.ConvertTimeFromUtc(DateTimeOffset.FromUnixTimeMilliseconds(ms).UtcDateTime, TimeZoneInfo.FindSystemTimeZoneById("Pacific/Auckland"));
        Assert.Equal(DateTime.Parse(expected), local);
        // On a Monday, "the Monday after" is that day.
        var monday = CoachForms.ProgramStartMs(new CoachInviteLink { ProgramStart = "monday" }, new DateTime(2026, 12, 21, 9, 0, 0, DateTimeKind.Utc), null);
        Assert.Equal(new DateTimeOffset(2026, 12, 21, 0, 0, 0, TimeSpan.Zero).ToUnixTimeMilliseconds(), monday);
    }
}
