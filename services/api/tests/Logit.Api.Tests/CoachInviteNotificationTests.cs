using System.Net.Http.Json;
using System.Text.Json;
using Logit.Api.Data.Entities;

namespace Logit.Api.Tests;

/// Round 10 (T4): a coach inviting someone by username used to tell them nothing; the invite
/// only showed on their Coaching page.
public class CoachInviteNotificationTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _api;
    public CoachInviteNotificationTests(ApiFactory api) => _api = api;

    [Fact]
    public async Task The_person_invited_gets_a_notification_from_the_coach()
    {
        var (coach, _, coachName) = await _api.SignUpAsync("cin_coach", UserTier.Studio);
        var (lifter, _, lifterName) = await _api.SignUpAsync("cin_lifter");

        var res = await coach.PostAsync($"/coach/clients/{lifterName}/invite", null);
        Assert.True(res.IsSuccessStatusCode, await res.Content.ReadAsStringAsync());

        var body = JsonDocument.Parse(await lifter.GetStringAsync("/notifications")).RootElement;
        var n = Assert.Single(body.GetProperty("notifications").EnumerateArray());
        Assert.Equal("CoachInvite", n.GetProperty("type").GetString());
        Assert.Equal(coachName, n.GetProperty("actor").GetProperty("username").GetString());
    }

    [Fact]
    public async Task A_program_assigned_to_a_client_tells_them_once()
    {
        var (coach, _, _) = await _api.SignUpAsync("cip_coach", UserTier.Studio);
        var (client, _, clientName) = await _api.SignUpAsync("cip_client");
        var invite = JsonDocument.Parse(await (await coach.PostAsync($"/coach/clients/{clientName}/invite", null)).Content.ReadAsStringAsync()).RootElement;
        await client.PostAsync($"/coach/invites/{invite.GetProperty("relationshipId").GetString()}/accept", JsonContent.Create(new { }));

        object Program(long at) => new { programId = "cprog_t", dataJson = "{}", updatedAtMs = at, recipientUsername = clientName };
        Assert.True((await coach.PostAsJsonAsync("/coach/programs", Program(1))).IsSuccessStatusCode);
        Assert.True((await coach.PostAsJsonAsync("/coach/programs", Program(2))).IsSuccessStatusCode); // an edit: no second one

        var body = JsonDocument.Parse(await client.GetStringAsync("/notifications")).RootElement;
        Assert.Single(body.GetProperty("notifications").EnumerateArray(), n => n.GetProperty("type").GetString() == "CoachProgram");
    }

    private static async Task<string[]> Types(HttpClient http) =>
        JsonDocument.Parse(await http.GetStringAsync("/notifications")).RootElement.GetProperty("notifications")
            .EnumerateArray().Select(n => n.GetProperty("type").GetString()!).ToArray();

    private async Task<(HttpClient Coach, HttpClient Client, string ClientName)> CoachedAsync(string p)
    {
        var (coach, _, _) = await _api.SignUpAsync($"{p}_coach", UserTier.Studio);
        var (client, _, clientName) = await _api.SignUpAsync($"{p}_client");
        var invite = JsonDocument.Parse(await (await coach.PostAsync($"/coach/clients/{clientName}/invite", null)).Content.ReadAsStringAsync()).RootElement;
        (await client.PostAsync($"/coach/invites/{invite.GetProperty("relationshipId").GetString()}/accept", JsonContent.Create(new { }))).EnsureSuccessStatusCode();
        return (coach, client, clientName);
    }

    // docs/user-flows.md N2: the coach used to find out only by looking.
    [Fact]
    public async Task Accepting_an_invite_tells_the_coach()
    {
        var (coach, _, _) = await CoachedAsync("cja");
        Assert.Equal(["CoachJoined"], await Types(coach));
    }

    // N3: the only message a request made was the coach's own auto reply, which goes to the client.
    [Fact]
    public async Task Asking_through_a_link_tells_the_coach()
    {
        var (coach, _, _) = await _api.SignUpAsync("crq_coach", UserTier.Studio);
        var link = JsonDocument.Parse(await (await coach.PostAsJsonAsync("/coach/links", new { name = "Bio" })).Content.ReadAsStringAsync()).RootElement;
        var (client, _, _) = await _api.SignUpAsync("crq_client");
        (await client.PostAsJsonAsync($"/coach/links/code/{link.GetProperty("code").GetString()}/request", new { })).EnsureSuccessStatusCode();
        Assert.Equal(["CoachRequest"], await Types(coach));
        Assert.Empty(await Types(client));
    }

    // N13
    [Fact]
    public async Task A_habit_given_to_a_client_tells_them_once()
    {
        var (coach, client, clientName) = await CoachedAsync("chb");
        object Habit(long at) => new { habitId = "h1", dataJson = "{}", updatedAtMs = at, recipientUsername = clientName };
        (await coach.PostAsJsonAsync("/coach/habits", Habit(1))).EnsureSuccessStatusCode();
        (await coach.PostAsJsonAsync("/coach/habits", Habit(2))).EnsureSuccessStatusCode(); // an edit: no second one
        Assert.Single(await Types(client), t => t == "CoachHabit");
    }

    // N11: a draft says nothing, sending says it once, editing after sending says nothing more.
    [Fact]
    public async Task Sending_a_check_in_tells_the_coach_once()
    {
        var (coach, client, clientName) = await CoachedAsync("cck");
        (await coach.PostAsJsonAsync("/coach/checkins", new { scheduleId = "s1", dataJson = "{}", updatedAtMs = 1, recipientUsername = clientName })).EnsureSuccessStatusCode();
        async Task Push(long at, string json) =>
            (await client.PostAsJsonAsync("/sync/checkins", new { submissions = new[] { new { id = "sub1", createdAtMs = 1, updatedAtMs = at, dataJson = json } } })).EnsureSuccessStatusCode();

        await Push(1, """{"scheduleId":"s1"}""");
        Assert.DoesNotContain("CoachCheckin", await Types(coach));
        await Push(2, """{"scheduleId":"s1","submittedAtMs":2}""");
        await Push(3, """{"scheduleId":"s1","submittedAtMs":2,"note":"edited"}""");
        Assert.Single(await Types(coach), t => t == "CoachCheckin");
    }
}
