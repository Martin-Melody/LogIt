using System.Net;
using System.Net.Http.Json;

namespace Logit.Api.Tests;

/// Security audit F13: on getlogit.app (hosted, Production) the admin key does nothing, whatever ADMIN_KEY says;
/// a self-hosted server and Development keep it.
public class AdminKeyHostedTests
{
    private const string Key = "test-admin-key-that-is-long-enough-1234";

    private static ApiFactory Api(string environment, bool selfHosted) => new()
    {
        AdminKey = Key,
        Environment = environment,
        Settings = { ["Deployment:SelfHosted"] = selfHosted ? "true" : "false" },
    };

    private static async Task<(HttpStatusCode Header, HttpStatusCode Register, HttpStatusCode Claim)> Try(ApiFactory api)
    {
        var anon = api.CreateClient();
        var header = new HttpRequestMessage(HttpMethod.Get, "/admin/api/users");
        header.Headers.Add("X-Admin-Key", Key);
        var h = (await anon.SendAsync(header)).StatusCode;
        var r = (await api.CreateClient().PostAsJsonAsync("/auth/register", new
        {
            username = "first", email = "first@example.com", password = "Passw0rd!long", displayName = "first", adminKey = Key,
        })).StatusCode;
        var (user, _, _) = await api.SignUpAsync("second");
        var c = (await user.PostAsJsonAsync("/admin/claim", new { key = Key })).StatusCode;
        return (h, r, c);
    }

    [Fact]
    public async Task The_key_is_off_on_the_hosted_production_server()
    {
        using var api = Api("Production", selfHosted: false);
        var (header, register, claim) = await Try(api);
        Assert.Equal(HttpStatusCode.Unauthorized, header);
        Assert.Equal(HttpStatusCode.Forbidden, register);
        Assert.Equal(HttpStatusCode.NotFound, claim);
    }

    [Theory]
    [InlineData("Production", true)]
    [InlineData("Development", false)]
    public async Task The_key_still_works_when_self_hosted_or_in_development(string environment, bool selfHosted)
    {
        using var api = Api(environment, selfHosted);
        var (header, register, claim) = await Try(api);
        Assert.Equal(HttpStatusCode.OK, header);
        Assert.Equal(HttpStatusCode.OK, register);
        Assert.Equal(HttpStatusCode.NoContent, claim);
    }
}
