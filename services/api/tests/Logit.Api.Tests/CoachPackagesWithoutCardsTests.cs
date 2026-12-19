using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Logit.Api.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Tests;

/// Packages with card payments switched off (Stripe not configured, as on production): free and
/// pay-me-directly packages, offered to a client who accepts, and the coach marking each period paid.
public class CoachPackagesWithoutCardsTests
{
    private static async Task<JsonElement> Json(HttpResponseMessage res)
    {
        var text = await res.Content.ReadAsStringAsync();
        Assert.True(res.IsSuccessStatusCode, $"{(int)res.StatusCode} {text}");
        return text.Length == 0 ? default : JsonDocument.Parse(text).RootElement.Clone();
    }

    private static object Pkg(string name, string billing, long cents = 0) => new
    {
        name, description = "Program and messages", amountCents = cents, interval = "month", weeks = (int?)null, hidden = false,
        billing, payNote = billing == "direct" ? "Revolut @grace" : null,
    };

    [Fact]
    public async Task Free_and_direct_packages_work_offered_accepted_and_marked_paid_but_card_packages_still_need_Stripe()
    {
        await using var api = new ApiFactory();
        var (coach, coachId, _) = await api.SignUpAsync("pk_coach", UserTier.Studio);
        var (client, clientId, _) = await api.SignUpAsync("pk_client");
        Guid rel = Guid.Empty;
        await api.WithDbAsync(async db =>
        {
            var r = new CoachClientRelationship { CoachId = coachId, ClientId = clientId, Status = CoachClientStatus.Active };
            db.CoachClientRelationships.Add(r);
            await db.SaveChangesAsync();
            rel = r.Id;
        });

        // Card payments are off: a card package is refused, free and direct ones are fine.
        Assert.Equal(HttpStatusCode.BadRequest, (await coach.PostAsJsonAsync("/coach/payments/packages", Pkg("Card", "card", 8000))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await coach.PostAsJsonAsync("/coach/payments/packages", Pkg("Free but priced?", "direct", 0))).StatusCode);
        var free = (await Json(await coach.PostAsJsonAsync("/coach/payments/packages", Pkg("Friends and family", "free", 5000)))).GetProperty("id").GetGuid();
        var direct = await Json(await coach.PostAsJsonAsync("/coach/payments/packages", Pkg("Online coaching", "direct", 12000)));
        Assert.Equal("direct", direct.GetProperty("billing").GetString());
        Assert.Equal("Revolut @grace", direct.GetProperty("payNote").GetString());
        var directId = direct.GetProperty("id").GetGuid();
        Assert.Equal(0, (await api.WithDbAsync(db => db.CoachPackages.SingleAsync(k => k.Id == free))).AmountCents); // free means free

        // Offer the direct package: nothing changes until the client accepts.
        var offerId = (await Json(await coach.PostAsJsonAsync($"/coach/payments/clients/{rel}/change-package", new { packageId = directId }))).GetProperty("offerId").GetGuid();
        Assert.Null(await api.WithDbAsync(db => db.CoachClientPayments.SingleOrDefaultAsync(p => p.RelationshipId == rel)));
        await Json(await client.PostAsync($"/coach/coaches/{rel}/package-change/{offerId}/accept", null));
        var p = await api.WithDbAsync(db => db.CoachClientPayments.SingleAsync(x => x.RelationshipId == rel));
        Assert.Equal((PaymentModes.Elsewhere, "direct", 12000), (p.Mode, p.Billing, p.AmountCents));
        Assert.True(p.PaidUntil <= DateTime.UtcNow); // due until the coach marks it paid

        // Mark as paid moves the date on by a month and tells the client.
        var until = (await Json(await coach.PostAsync($"/coach/payments/clients/{rel}/mark-paid", null))).GetProperty("paidUntil").GetDateTime();
        Assert.Equal(p.PaidUntil!.Value.AddMonths(1), until, TimeSpan.FromSeconds(1));
        Assert.True(await api.WithDbAsync(db => db.CoachMessages.AnyAsync(m => m.RelationshipId == rel && m.Kind == "marked-paid")));
        var clients = (await Json(await coach.GetAsync("/coach/payments"))).GetProperty("clients");
        Assert.Equal("direct", clients[0].GetProperty("billing").GetString());

        // A free package is accepted the same way and is never due; marking it paid isn't possible.
        var freeOffer = (await Json(await coach.PostAsJsonAsync($"/coach/payments/clients/{rel}/change-package", new { packageId = free }))).GetProperty("offerId").GetGuid();
        await Json(await client.PostAsync($"/coach/coaches/{rel}/package-change/{freeOffer}/accept", null));
        var after = await api.WithDbAsync(db => db.CoachClientPayments.SingleAsync(x => x.RelationshipId == rel));
        Assert.Equal(("free", (DateTime?)null, 0L), (after.Billing, after.PaidUntil, after.AmountCents));
        Assert.Equal(HttpStatusCode.Conflict, (await coach.PostAsync($"/coach/payments/clients/{rel}/mark-paid", null)).StatusCode);
    }

    [Fact]
    public async Task A_new_client_taking_a_direct_pay_offer_starts_on_the_package_without_checkout()
    {
        await using var api = new ApiFactory();
        var (coach, coachId, _) = await api.SignUpAsync("pk_coach2", UserTier.Studio);
        var (client, _, clientName) = await api.SignUpAsync("pk_client2");
        var pkg = (await Json(await coach.PostAsJsonAsync("/coach/payments/packages", Pkg("Online coaching", "direct", 12000)))).GetProperty("id").GetGuid();
        var invite = await Json(await coach.PostAsJsonAsync($"/coach/clients/{clientName}/invite", new { offer = true, packageId = pkg }));
        var offerId = invite.GetProperty("offerId").GetGuid();
        var card = (await Json(await client.GetAsync($"/coach/offers/{offerId}"))).GetProperty("offer");
        Assert.False(card.GetProperty("pays").GetBoolean());
        Assert.Equal("Revolut @grace", card.GetProperty("payNote").GetString());
        var rel = invite.GetProperty("relationshipId").GetGuid();
        await Json(await client.PostAsJsonAsync($"/coach/offers/{offerId}/take", new { agreed = true }));
        var p = await api.WithDbAsync(db => db.CoachClientPayments.SingleAsync(x => x.RelationshipId == rel));
        Assert.Equal(("direct", pkg), (p.Billing, p.PackageId));
    }
}
