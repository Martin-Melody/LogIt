using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Xunit;

namespace Logit.Api.Tests;

/// Mock-up B4 (Martin, 2026-12-01): new accounts start private, and the web and Google are their own switch.
public class PrivateByDefaultTests
{
    [Fact]
    public async Task A_new_account_starts_private_and_off_the_web_until_both_are_turned_on()
    {
        await using var factory = new ApiFactory { Settings = { ["Social:NewAccountsPrivate"] = "true" } };
        var client = factory.CreateClient();
        var name = "priv" + Guid.NewGuid().ToString("N")[..8];
        var reg = await client.PostAsJsonAsync("/auth/register", new { username = name, email = $"{name}@example.com", password = "test-pass-1234", displayName = "Priv" });
        reg.EnsureSuccessStatusCode();
        var token = JsonDocument.Parse(await reg.Content.ReadAsStringAsync()).RootElement.GetProperty("accessToken").GetString();
        client.DefaultRequestHeaders.Authorization = new("Bearer", token);

        var settings = JsonDocument.Parse(await client.GetStringAsync("/users/me/social-settings")).RootElement;
        Assert.True(settings.GetProperty("isPrivate").GetBoolean());
        Assert.False(settings.GetProperty("showOnWeb").GetBoolean());
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/public/users/{name}")).StatusCode);

        // Public in LogIt only: still not on the web.
        (await client.PutAsJsonAsync("/users/me/social-settings", new { isPrivate = false })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/public/users/{name}")).StatusCode);

        // And on the web once they say so.
        (await client.PutAsJsonAsync("/users/me/social-settings", new { showOnWeb = true })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync($"/public/users/{name}")).StatusCode);
    }
}
