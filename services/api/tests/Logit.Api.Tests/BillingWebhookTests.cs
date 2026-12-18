using System.Net;
using System.Security.Cryptography;
using System.Text;
using Logit.Api.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Tests;

public class BillingWebhookTests
{
    /// A checkout.session.completed event signed the way Stripe does it, with the given key.
    private static HttpRequestMessage SignedCheckout(Guid userId, string key)
    {
        var body = """
            {"id":"evt_forged","object":"event","api_version":"VER","created":1,"type":"checkout.session.completed",
             "data":{"object":{"id":"cs_forged","object":"checkout.session","client_reference_id":"UID","subscription":"sub_forged","metadata":{"plan":"studio"}}}}
            """.Replace("VER", Stripe.StripeConfiguration.ApiVersion).Replace("UID", userId.ToString());
        var t = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var sig = Convert.ToHexString(new HMACSHA256(Encoding.UTF8.GetBytes(key)).ComputeHash(Encoding.UTF8.GetBytes($"{t}.{body}"))).ToLowerInvariant();
        var req = new HttpRequestMessage(HttpMethod.Post, "/billing/webhook") { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        req.Headers.Add("Stripe-Signature", $"t={t},v1={sig}");
        return req;
    }

    [Fact]
    public async Task A_webhook_signed_with_an_empty_key_does_not_upgrade_anyone_when_no_secret_is_set()
    {
        using var f = new ApiFactory();
        var (http, id, _) = await f.SignUpAsync("forger");
        var res = await http.SendAsync(SignedCheckout(id, ""));
        Assert.Equal(UserTier.Free, await f.WithDbAsync(db => db.Users.Where(u => u.Id == id).Select(u => u.Tier).SingleAsync()));
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }
}
