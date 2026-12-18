using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Logit.Api.Data.Entities;

namespace Logit.Api.Tests;

/// Password length, reset limits and a stolen refresh token.
public class AuthHardeningTests
{
    private static Task<HttpResponseMessage> Register(HttpClient http, string name, string password) =>
        http.PostAsJsonAsync("/auth/register", new { username = name, email = $"{name}@example.com", password, displayName = name });

    [Fact]
    public async Task Passwords_need_eight_characters_to_register_change_or_reset()
    {
        using var api = new ApiFactory();
        var http = api.CreateClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await Register(http, "shorty", "a")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Register(http, "shorty", "1234567")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Register(http, "shorty", "12345678")).StatusCode);

        var (me, id, _) = await api.SignUpAsync("changer");
        Assert.Equal(HttpStatusCode.BadRequest, (await me.PostAsJsonAsync("/auth/change-password", new { currentPassword = "Passw0rd!long", newPassword = "short" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await me.PostAsJsonAsync("/auth/change-password", new { currentPassword = "Passw0rd!long", newPassword = "longenough1" })).StatusCode);

        await api.WithDbAsync(async db =>
        {
            db.PasswordResetTokens.Add(new PasswordResetToken { UserId = id, Token = "tok1", ExpiresAt = DateTime.UtcNow.AddHours(1) });
            await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.BadRequest, (await http.PostAsJsonAsync("/auth/reset-password", new { token = "tok1", newPassword = "abc" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await http.PostAsJsonAsync("/auth/reset-password", new { token = "tok1", newPassword = "abcdefgh" })).StatusCode); // token wasn't used up
    }

    [Fact]
    public async Task Forgot_and_reset_password_are_limited_per_address()
    {
        using var api = new ApiFactory { Settings = { ["Auth:ResetsPer10Minutes"] = "2" } };
        var http = api.CreateClient();
        for (var i = 0; i < 2; i++)
            Assert.NotEqual(HttpStatusCode.TooManyRequests, (await http.PostAsJsonAsync("/auth/forgot-password", new { email = "a@example.com" })).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await http.PostAsJsonAsync("/auth/forgot-password", new { email = "a@example.com" })).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await http.PostAsJsonAsync("/auth/reset-password", new { token = "x", newPassword = "abcdefgh" })).StatusCode);
    }

    [Fact]
    public async Task Using_a_refresh_token_twice_signs_the_whole_session_out()
    {
        using var api = new ApiFactory();
        var http = api.CreateClient();
        var first = (await (await Register(http, "robin", "Passw0rd!long")).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json)).GetProperty("refreshToken").GetString();
        var second = (await (await http.PostAsJsonAsync("/auth/refresh", new { refreshToken = first })).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json)).GetProperty("refreshToken").GetString();

        Assert.Equal(HttpStatusCode.Unauthorized, (await http.PostAsJsonAsync("/auth/refresh", new { refreshToken = first })).StatusCode); // a copy of the old one
        Assert.Equal(HttpStatusCode.Unauthorized, (await http.PostAsJsonAsync("/auth/refresh", new { refreshToken = second })).StatusCode); // so the newest is gone too
    }
}
