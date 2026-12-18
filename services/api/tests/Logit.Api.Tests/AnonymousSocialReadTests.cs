using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Logit.Api.Tests;

/// Signed out, the social lists show only accounts that chose to be on the web (ShowOnWeb).
public class AnonymousSocialReadTests : IDisposable
{
    private readonly ApiFactory _api = new();
    public void Dispose() => _api.Dispose();

    [Fact]
    public async Task Signed_out_followers_following_posts_and_comments_need_the_account_to_be_on_the_web()
    {
        var (ava, _, _) = await _api.SignUpAsync("ava");
        var (ben, _, _) = await _api.SignUpAsync("ben");
        var post = await (await ava.PostAsJsonAsync("/posts", new { type = "Text", body = "hello" })).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        var id = post.GetProperty("id").GetString();
        string[] urls = ["/users/ava/followers", "/users/ava/following", "/users/ava/posts", $"/posts/{id}/comments"];
        var anon = _api.CreateClient();

        foreach (var u in urls) Assert.Equal(HttpStatusCode.OK, (await anon.GetAsync(u)).StatusCode);

        (await ava.PutAsJsonAsync("/users/me/social-settings", new { showOnWeb = false })).EnsureSuccessStatusCode();
        foreach (var u in urls)
        {
            Assert.Equal(HttpStatusCode.NotFound, (await anon.GetAsync(u)).StatusCode);
            Assert.Equal(HttpStatusCode.OK, (await ben.GetAsync(u)).StatusCode); // signed in: as before
        }
    }
}
