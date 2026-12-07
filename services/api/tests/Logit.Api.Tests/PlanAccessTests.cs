using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Logit.Api.Data.Entities;

namespace Logit.Api.Tests;

/// docs/plan-editor.md: what a coach can do with a client's own plans. The client picks: nothing, see, see and
/// suggest (the default) or change. Suggestions wait for the client to use or turn down.
public class PlanAccessTests
{
    private static object Row(string id, long updated, string name) =>
        new { id, createdAtMs = 1, updatedAtMs = updated, dataJson = JsonSerializer.Serialize(new { id, name }), deletedAtMs = (long?)null };

    [Fact]
    public async Task Suggest_by_default_change_when_allowed_and_nothing_hides_them()
    {
        using var api = new ApiFactory();
        var (coach, coachId, _) = await api.SignUpAsync("cora", UserTier.Studio);
        var (client, clientId, _) = await api.SignUpAsync("niall", UserTier.Pro);
        var relId = await api.WithDbAsync(async db =>
        {
            var rel = new CoachClientRelationship { CoachId = coachId, ClientId = clientId, Status = CoachClientStatus.Active };
            db.CoachClientRelationships.Add(rel);
            await db.SaveChangesAsync();
            return rel.Id;
        });
        (await client.PostAsJsonAsync("/sync/plans", new { plans = new[] { Row("plan-1", 10, "Peak") } })).EnsureSuccessStatusCode();

        // The default: the coach sees the plan and suggests; changing it is refused.
        var seen = await (await coach.GetAsync($"/sync/plans?since=0&clientId={clientId}")).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        Assert.Single(seen.GetProperty("plans").EnumerateArray());
        var refused = await coach.PostAsJsonAsync($"/sync/plans?clientId={clientId}", new { plans = new[] { Row("plan-1", 20, "Coach peak") } });
        Assert.Equal(HttpStatusCode.Forbidden, refused.StatusCode);
        var suggested = await coach.PostAsJsonAsync($"/coach/clients/{clientId}/plan-suggestions", new { planId = "plan-1", blockId = "squat", week = 3, text = "2x2 @92.5%", note = "Two good doubles" });
        suggested.EnsureSuccessStatusCode();

        // The client sees it waiting, with who suggested it, and uses it.
        var waiting = await (await client.GetAsync("/plans/suggestions")).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        var s = waiting.GetProperty("suggestions").EnumerateArray().Single();
        Assert.Equal("2x2 @92.5%", s.GetProperty("text").GetString());
        Assert.Equal(3, s.GetProperty("week").GetInt32());
        var answered = await client.PostAsJsonAsync($"/plans/suggestions/{s.GetProperty("id").GetString()}/answer", new { accept = true });
        Assert.Equal("accepted", (await answered.Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json)).GetProperty("status").GetString());
        Assert.Empty((await (await client.GetAsync("/plans/suggestions")).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json)).GetProperty("suggestions").EnumerateArray());

        // "Change": the coach's change is saved on the client's plan; deleting one is still refused.
        (await client.PutAsJsonAsync($"/coach/relationships/{relId}/sharing", new { workouts = true, nutrition = true, bodyweight = true, habits = true, checkins = true, plans = "change" })).EnsureSuccessStatusCode();
        (await coach.PostAsJsonAsync($"/sync/plans?clientId={clientId}", new { plans = new[] { Row("plan-1", 20, "Coach peak") } })).EnsureSuccessStatusCode();
        var mine = await (await client.GetAsync("/sync/plans?since=0")).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        Assert.Contains("Coach peak", mine.GetProperty("plans").EnumerateArray().Single().GetProperty("dataJson").GetString());
        var delete = await coach.PostAsJsonAsync($"/sync/plans?clientId={clientId}", new { plans = new[] { new { id = "plan-1", createdAtMs = 1, updatedAtMs = 30, dataJson = (string?)null, deletedAtMs = 30L } } });
        Assert.Equal(HttpStatusCode.BadRequest, delete.StatusCode);

        // "Nothing": the plans aren't shared, and suggestions are refused.
        (await client.PutAsJsonAsync($"/coach/relationships/{relId}/sharing", new { workouts = true, nutrition = true, bodyweight = true, habits = true, checkins = true, plans = "none" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await coach.GetAsync($"/sync/plans?since=0&clientId={clientId}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await coach.PostAsJsonAsync($"/coach/clients/{clientId}/plan-suggestions", new { planId = "plan-1", blockId = "squat", week = 3, text = "3x3" })).StatusCode);

        // An older app that doesn't send plans leaves the choice as it was.
        (await client.PutAsJsonAsync($"/coach/relationships/{relId}/sharing", new { workouts = true, nutrition = true, bodyweight = true, habits = true, checkins = true })).EnsureSuccessStatusCode();
        Assert.Equal("none", await api.WithDbAsync(async db => (await db.CoachClientRelationships.FindAsync(relId))!.PlansAccess));
    }
}
