using System.Net;
using System.Net.Http.Json;
using System.Text;
using Logit.Api.Data.Entities;
using Logit.Api.Features.Coach.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Logit.Api.Tests;

/// Security audit F10: deleting an account stops its own Stripe plan and leaves no rows naming the person.
public class DeleteAccountCleanupTests
{
    private static ApiFactory Api(FakeCoachStripe stripe) => new()
    {
        ConfigureTestServices = s => { s.RemoveAll<ICoachStripe>(); s.AddSingleton<ICoachStripe>(stripe); },
    };

    private static HttpRequestMessage Delete() => new(HttpMethod.Delete, "/auth/account")
    {
        Content = new StringContent("{\"password\":\"Passw0rd!long\"}", Encoding.UTF8, "application/json"),
    };

    private static BillingSubscription Sub(Guid userId, SubscriptionSource source, string id, SubscriptionState state = SubscriptionState.Active) =>
        new() { UserId = userId, Source = source, ExternalId = id, ProductId = "p", Plan = UserTier.Pro, State = state };

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Deleting_cancels_the_own_stripe_plan_now_and_a_stripe_failure_does_not_block_it(bool stripeDown)
    {
        var stripe = new FakeCoachStripe { CancelFails = stripeDown };
        await using var api = Api(stripe);
        var (http, id, _) = await api.SignUpAsync("pat", UserTier.Pro);
        await api.WithDbAsync(async db =>
        {
            db.BillingSubscriptions.AddRange(Sub(id, SubscriptionSource.Stripe, "sub_live"), Sub(id, SubscriptionSource.Google, "play_token"),
                Sub(id, SubscriptionSource.Stripe, "sub_old", SubscriptionState.Expired));
            await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.NoContent, (await http.SendAsync(Delete())).StatusCode);
        Assert.Equal(stripeDown ? [] : ["sub_live"], stripe.Cancelled);
        Assert.False(await api.WithDbAsync(db => db.Users.AnyAsync(u => u.Id == id)));
    }

    [Fact]
    public async Task Deleting_removes_both_sides_plan_suggestions_and_clears_the_other_stale_ids()
    {
        await using var api = Api(new FakeCoachStripe());
        var (http, id, _) = await api.SignUpAsync("pat");
        var (_, otherId, _) = await api.SignUpAsync("sam");
        await api.WithDbAsync(async db =>
        {
            db.PlanSuggestions.AddRange(new PlanSuggestion { ClientId = id, CoachId = otherId }, new PlanSuggestion { ClientId = otherId, CoachId = id },
                new PlanSuggestion { ClientId = otherId, CoachId = otherId });
            db.Reports.AddRange(new Report { ReporterId = otherId, TargetType = ReportTargetType.User, TargetId = id },
                new Report { ReporterId = otherId, TargetType = ReportTargetType.Post, TargetId = id, ReviewerId = id });
            db.SyncedInsightCharts.Add(new SyncedInsightChart { ClientId = "c1", UserId = otherId, SentByUserId = id, DataJson = "{}" });
            db.PairingRequests.Add(new PairingRequest { CodeHash = "h", PollSecretHash = "s", ExpiresAt = DateTime.UtcNow.AddMinutes(2), ApprovedUserId = id });
            await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.NoContent, (await http.SendAsync(Delete())).StatusCode);
        await api.WithDbAsync(async db =>
        {
            Assert.Equal(1, await db.PlanSuggestions.CountAsync());
            Assert.Equal([ReportTargetType.Post], await db.Reports.Select(r => r.TargetType).ToListAsync());
            Assert.Null((await db.Reports.SingleAsync()).ReviewerId);
            Assert.Null((await db.SyncedInsightCharts.SingleAsync()).SentByUserId);
            Assert.Null((await db.PairingRequests.SingleAsync()).ApprovedUserId);
        });
    }
}
