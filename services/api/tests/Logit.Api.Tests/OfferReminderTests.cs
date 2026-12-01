using System.Net.Http.Json;
using System.Text.Json;
using Logit.Api.Data.Entities;
using Logit.Api.Features.Coach;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Tests;

/// 21.60: an offer shows in the client's Notifications, and the day before its hold ends they're reminded once.
public class OfferReminderTests
{
    private static async Task<JsonElement> Json(HttpResponseMessage res)
    {
        var text = await res.Content.ReadAsStringAsync();
        Assert.True(res.IsSuccessStatusCode, $"{(int)res.StatusCode} {text}");
        return text.Length == 0 ? default : JsonDocument.Parse(text).RootElement.Clone();
    }

    [Fact]
    public async Task An_offer_is_a_notification_and_is_reminded_once_the_day_before_it_ends()
    {
        await using var api = new ApiFactory();
        var (coach, coachId, coachName) = await api.SignUpAsync("coach_remind", UserTier.Studio);
        var (client, clientId, _) = await api.SignUpAsync("client_remind");
        var answers = new Dictionary<string, string> { ["goal"] = "Strength", ["experience"] = "3+ years", ["days"] = "3", ["food"] = "No" };
        var rel = (await Json(await client.PostAsJsonAsync($"/coach/ask/{coachName}", new { answers }))).GetProperty("relationshipId").GetGuid();
        await Json(await coach.PostAsJsonAsync($"/coach/requests/{rel}/offer", new { }));

        await api.WithDbAsync(async db =>
        {
            var told = await db.Notifications.SingleAsync(n => n.UserId == clientId && n.Type == NotificationType.CoachOffer);
            Assert.Equal(coachId, told.ActorId);
            // The step's push already went: not pushed a second time.
            Assert.NotNull(told.PushedAt);

            var offer = await db.CoachOffers.SingleAsync(o => o.RelationshipId == rel);
            var now = offer.HoldUntil.AddHours(-12);
            // Not yet: the hold has more than a day left.
            Assert.Equal(0, await OfferReminders.SweepAsync(db, offer.HoldUntil.AddHours(-30)));
            Assert.Equal(1, await OfferReminders.SweepAsync(db, now));
            Assert.Equal(0, await OfferReminders.SweepAsync(db, now.AddHours(1)));
            Assert.Equal(1, await db.Notifications.CountAsync(n => n.UserId == clientId && n.Type == NotificationType.CoachOfferEnding));
        });
    }
}
