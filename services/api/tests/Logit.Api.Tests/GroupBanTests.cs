using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Logit.Api.Tests;

/// Security audit F5: leaving must not undo a removal or a mute, and the invite code is for organisers.
public class GroupBanTests : IDisposable
{
    private readonly ApiFactory _api = new();
    public void Dispose() => _api.Dispose();

    private static async Task<JsonElement> Json(HttpResponseMessage res)
    {
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
    }

    private async Task<(HttpClient Conor, HttpClient Dev, string Id, string Code)> SetUp(string access)
    {
        var (conor, _, _) = await _api.SignUpAsync("conor");
        var (dev, _, _) = await _api.SignUpAsync("dev");
        var g = await Json(await conor.PostAsJsonAsync("/groups", new { name = "Iron Club", access = "Open" }));
        var (id, code) = (g.GetProperty("id").GetString()!, g.GetProperty("inviteCode").GetString()!);
        (await dev.PostAsJsonAsync($"/groups/join/{code}", new { })).EnsureSuccessStatusCode();
        if (access != "Open") (await conor.PatchAsJsonAsync($"/groups/{id}", new { access })).EnsureSuccessStatusCode();
        return (conor, dev, id, code);
    }

    [Fact]
    public async Task A_removed_member_cannot_rejoin_by_code_or_id_until_an_organiser_lets_them_back()
    {
        var (conor, dev, id, code) = await SetUp("Open");
        (await conor.DeleteAsync($"/groups/{id}/members/dev")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await dev.PostAsJsonAsync($"/groups/join/{code}", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await dev.PostAsJsonAsync($"/groups/{id}/join", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await dev.PostAsJsonAsync("/forum", new { groupId = id, title = "Back again" })).StatusCode);
        (await conor.DeleteAsync($"/groups/{id}/bans/dev")).EnsureSuccessStatusCode();
        (await dev.PostAsJsonAsync($"/groups/join/{code}", new { })).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Leaving_does_not_end_a_mute_but_a_plain_leave_can_rejoin()
    {
        var (conor, dev, id, code) = await SetUp("Open");
        (await conor.PutAsJsonAsync($"/groups/{id}/members/dev/mute", new { minutes = 60 })).EnsureSuccessStatusCode();
        (await dev.DeleteAsync($"/groups/{id}/members/dev")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await dev.PostAsJsonAsync($"/groups/join/{code}", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await dev.PostAsJsonAsync("/forum", new { groupId = id, title = "Hello" })).StatusCode);
        // Lifting the mute (as before: minutes null) also frees them, even though they are no longer a member.
        (await conor.DeleteAsync($"/groups/{id}/bans/dev")).EnsureSuccessStatusCode();
        (await dev.PostAsJsonAsync($"/groups/join/{code}", new { })).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Only_organisers_and_moderators_see_the_invite_code()
    {
        var (conor, dev, id, _) = await SetUp("Request");
        Assert.NotEmpty((await Json(await conor.GetAsync($"/groups/{id}"))).GetProperty("inviteCode").GetString()!);
        Assert.Equal("", (await Json(await dev.GetAsync($"/groups/{id}"))).GetProperty("inviteCode").GetString());
        // An Open group's link is no secret (anyone can find and join it), so members may share it.
        (await conor.PatchAsJsonAsync($"/groups/{id}", new { access = "Open" })).EnsureSuccessStatusCode();
        Assert.NotEmpty((await Json(await dev.GetAsync($"/groups/{id}"))).GetProperty("inviteCode").GetString()!);
    }

    [Fact]
    public async Task Joining_by_code_a_group_that_asks_becomes_a_request()
    {
        var (conor, dev, id, code) = await SetUp("Request");
        (await dev.DeleteAsync($"/groups/{id}/members/dev")).EnsureSuccessStatusCode();
        var res = await Json(await dev.PostAsJsonAsync($"/groups/join/{code}", new { }));
        Assert.Equal("requested", res.GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await dev.GetAsync($"/groups/{id}")).StatusCode);
        (await conor.PostAsync($"/groups/{id}/requests/dev", null)).EnsureSuccessStatusCode();
        (await dev.GetAsync($"/groups/{id}")).EnsureSuccessStatusCode();
    }
}
