using System.Net;
using Logit.Api.Data.Entities;

namespace Logit.Api.Tests;

/// Security audit F7: a coach who dropped from Studio keeps the relationship but not the client's data
/// (the same lock the /coach routes have); a self-hosted server has no tiers, so it never locks.
public class CoachDowngradeReadTests
{
    private static async Task<(HttpClient Coach, Guid ClientId)> Setup(ApiFactory api, UserTier coachTier)
    {
        var (coach, coachId, _) = await api.SignUpAsync("cora", coachTier);
        var (_, clientId, _) = await api.SignUpAsync("niall", UserTier.Pro);
        await api.WithDbAsync(async db =>
        {
            db.CoachClientRelationships.Add(new CoachClientRelationship { CoachId = coachId, ClientId = clientId, Status = CoachClientStatus.Active });
            await db.SaveChangesAsync();
        });
        return (coach, clientId);
    }

    [Fact]
    public async Task A_coach_who_is_no_longer_on_studio_cannot_pull_a_clients_data()
    {
        using var api = new ApiFactory();
        var (coach, clientId) = await Setup(api, UserTier.Studio);
        Assert.Equal(HttpStatusCode.OK, (await coach.GetAsync($"/sync/sessions?since=0&clientId={clientId}")).StatusCode);
        await api.SetTierAsync((await api.WithDbAsync(db => Task.FromResult(db.Users.Single(u => u.Username == "cora").Id))), UserTier.Pro);
        Assert.Equal(HttpStatusCode.Forbidden, (await coach.GetAsync($"/sync/sessions?since=0&clientId={clientId}")).StatusCode);
    }

    [Fact]
    public async Task On_a_self_hosted_server_every_coach_can_pull()
    {
        using var api = new ApiFactory { Settings = { ["Deployment:SelfHosted"] = "true" } };
        var (coach, clientId) = await Setup(api, UserTier.Free);
        Assert.Equal(HttpStatusCode.OK, (await coach.GetAsync($"/sync/sessions?since=0&clientId={clientId}")).StatusCode);
    }
}
