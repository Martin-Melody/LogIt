using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Logit.Api.Data.Entities;

namespace Logit.Api.Tests;

/// Lighter blocks (mock-up "How hard was that?", boards 5–7): a lifter's training block tags sync, a coach
/// sets blocks for a client and changes only their own, and the client can't change a coach's.
public class TrainingBlockSyncTests
{
    private static object Row(string id, long updated, string json) => new { id, createdAtMs = 1, updatedAtMs = updated, dataJson = json };
    private static object Body(params object[] rows) => new { blocks = rows };

    private static async Task<List<JsonElement>> Pull(HttpClient http, string query = "")
    {
        var res = await http.GetFromJsonAsync<JsonElement>($"/sync/training-blocks?since=0{query}", ApiFactory.Json);
        return res.GetProperty("blocks").EnumerateArray().ToList();
    }

    [Fact]
    public async Task A_coach_sets_a_block_the_client_pulls_and_cannot_change()
    {
        using var api = new ApiFactory();
        var (coach, coachId, _) = await api.SignUpAsync("cora", UserTier.Studio);
        var (client, clientId, _) = await api.SignUpAsync("niall", UserTier.Free);
        var (stranger, _, _) = await api.SignUpAsync("sam", UserTier.Studio);
        await api.WithDbAsync(async db =>
        {
            db.CoachClientRelationships.Add(new CoachClientRelationship { CoachId = coachId, ClientId = clientId, Status = CoachClientStatus.Active });
            await db.SaveChangesAsync();
            return 0;
        });
        var coachJson = $"{{\"loadPct\":70,\"note\":\"Left shoulder\",\"setBy\":{{\"coachId\":\"{coachId}\",\"name\":\"Cora\"}}}}";

        // A Free client of a coach syncs blocks too, and their own come and go as usual.
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync("/sync/training-blocks", Body(Row("tbt_own", 2, "{\"loadPct\":80}")))).StatusCode);

        // The coach writes only rows that say they set them.
        await coach.PostAsJsonAsync($"/sync/training-blocks?clientId={clientId}", Body(Row("tbt_bad", 2, "{\"loadPct\":50}")));
        Assert.Equal(HttpStatusCode.NoContent, (await coach.PostAsJsonAsync($"/sync/training-blocks?clientId={clientId}", Body(Row("tbt_c", 2, coachJson)))).StatusCode);
        var mine = await Pull(client);
        Assert.Equal(new[] { "tbt_c", "tbt_own" }, mine.Select(r => r.GetProperty("id").GetString()).Order().ToArray());

        // The client's change to the coach's block is ignored; the coach can't touch the client's own.
        await client.PostAsJsonAsync("/sync/training-blocks", Body(Row("tbt_c", 9, "{\"loadPct\":100}")));
        await coach.PostAsJsonAsync($"/sync/training-blocks?clientId={clientId}", Body(Row("tbt_own", 9, coachJson)));
        var after = (await Pull(client)).ToDictionary(r => r.GetProperty("id").GetString()!, r => r.GetProperty("dataJson").GetString());
        Assert.Contains("Left shoulder", after["tbt_c"]);
        Assert.Equal("{\"loadPct\":80}", after["tbt_own"]);

        // The coach reads both; someone who isn't their coach reads nothing and writes nothing.
        Assert.Equal(2, (await Pull(coach, $"&clientId={clientId}")).Count);
        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.GetAsync($"/sync/training-blocks?since=0&clientId={clientId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await stranger.PostAsJsonAsync($"/sync/training-blocks?clientId={clientId}", Body(Row("tbt_x", 2, coachJson)))).StatusCode);
    }
}
