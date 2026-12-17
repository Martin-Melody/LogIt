using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Logit.Api.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Tests;

/// A client's own moves and skips of a coach's program days (round 30 follow-up): saved beside the coach's
/// copy, so a coach edit leaves them; both sides read them back.
public class ClientProgramMovesTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _api;
    public ClientProgramMovesTests(ApiFactory api) => _api = api;

    private static async Task<JsonElement> Json(HttpResponseMessage res)
    {
        Assert.True(res.IsSuccessStatusCode, $"{(int)res.StatusCode} {await res.Content.ReadAsStringAsync()}");
        var text = await res.Content.ReadAsStringAsync();
        return text.Length == 0 ? default : JsonDocument.Parse(text).RootElement.Clone();
    }

    private static string ProgramJson(long updatedAtMs) => JsonSerializer.Serialize(new
    {
        id = "cprog_mv", name = "Strength base", lengthWeeks = 1, startMode = "manual", archived = false, createdAtMs = 1, updatedAtMs,
        weeks = new[] { new { id = "w1", weekNumber = 1, days = Array.Empty<object>() } },
    });

    private async Task<(HttpClient Coach, HttpClient Client, string ProgramId)> CoachedAsync(string tag)
    {
        var (coach, _, _) = await _api.SignUpAsync($"coach_{tag}", UserTier.Studio);
        await Json(await coach.PostAsJsonAsync("/coach/programs", new { programId = "cprog_mv", dataJson = ProgramJson(1), updatedAtMs = 1 }));
        var link = await Json(await coach.PostAsJsonAsync("/coach/links", new { name = "Join", joinStraightAway = true, programId = "cprog_mv" }));
        var (client, clientId, _) = await _api.SignUpAsync($"client_{tag}");
        await Json(await client.PostAsJsonAsync($"/coach/links/code/{link.GetProperty("code").GetString()}/request", new { timeZone = "Europe/Dublin" }));
        var copy = await _api.WithDbAsync(db => db.CoachPrograms.AsNoTracking().SingleAsync(p => p.RecipientUserId == clientId));
        return (coach, client, copy.ProgramId);
    }

    private static async Task<JsonElement> AssignedAsync(HttpClient client) =>
        (await Json(await client.GetAsync("/coach/programs/assigned?since=0"))).GetProperty("programs")[0];

    [Fact]
    public async Task The_client_saves_a_skip_and_a_move_and_both_sides_read_them_back()
    {
        var (coach, client, id) = await CoachedAsync("moves");
        var res = await client.PutAsJsonAsync($"/coach/programs/assigned/{id}/moves", new { moves = new object[] { new { week = 1, dayId = "d1", to = (int?)null }, new { week = 1, dayId = "d2", to = 4 } } });
        await Json(res);

        var mine = JsonDocument.Parse((await AssignedAsync(client)).GetProperty("weekMovesJson").GetString()!).RootElement;
        Assert.Equal(2, mine.GetArrayLength());
        Assert.Equal(JsonValueKind.Null, mine[0].GetProperty("to").ValueKind);
        Assert.Equal(4, mine[1].GetProperty("to").GetInt32());

        var coachs = (await Json(await coach.GetAsync("/coach/programs"))).GetProperty("programs")[0];
        Assert.Equal(2, JsonDocument.Parse(coachs.GetProperty("weekMovesJson").GetString()!).RootElement.GetArrayLength());

        // The coach editing the program leaves the client's moves alone.
        await Json(await coach.PostAsJsonAsync("/coach/programs", new { programId = id, dataJson = ProgramJson(5), updatedAtMs = 5 }));
        Assert.NotNull((await AssignedAsync(client)).GetProperty("weekMovesJson").GetString());

        // Putting everything back clears the column.
        await Json(await client.PutAsJsonAsync($"/coach/programs/assigned/{id}/moves", new { moves = Array.Empty<object>() }));
        Assert.Equal(JsonValueKind.Null, (await AssignedAsync(client)).GetProperty("weekMovesJson").ValueKind);
    }

    [Fact]
    public async Task Bad_moves_and_other_peoples_programs_are_refused()
    {
        var (_, client, id) = await CoachedAsync("badmoves");
        var bad = await client.PutAsJsonAsync($"/coach/programs/assigned/{id}/moves", new { moves = new[] { new { week = 1, dayId = "d1", to = 9 } } });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        var zero = await client.PutAsJsonAsync($"/coach/programs/assigned/{id}/moves", new { moves = new[] { new { week = 0, dayId = "d1", to = 1 } } });
        Assert.Equal(HttpStatusCode.BadRequest, zero.StatusCode);

        var (stranger, _, _) = await _api.SignUpAsync("stranger_moves");
        var res = await stranger.PutAsJsonAsync($"/coach/programs/assigned/{id}/moves", new { moves = Array.Empty<object>() });
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }
}
