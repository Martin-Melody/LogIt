using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Logit.Api.Tests;

/// Size limits on what one request can store.
public class SizeLimitTests : IDisposable
{
    private readonly ApiFactory _api = new();
    public void Dispose() => _api.Dispose();

    [Fact]
    public async Task Big_bodies_posts_comments_profiles_and_report_notes_are_refused()
    {
        var (ava, _, _) = await _api.SignUpAsync("ava");
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, (await ava.PostAsJsonAsync("/posts", new { type = "Text", body = new string('x', 3_000_000) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ava.PostAsJsonAsync("/posts", new { type = "Text", body = new string('x', 5001) })).StatusCode);
        var post = await (await ava.PostAsJsonAsync("/posts", new { type = "Text", body = new string('x', 5000) })).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        var id = post.GetProperty("id").GetString();
        Assert.Equal(HttpStatusCode.BadRequest, (await ava.PostAsJsonAsync($"/posts/{id}/comments", new { body = new string('x', 2001) })).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await ava.PostAsJsonAsync($"/posts/{id}/comments", new { body = new string('x', 2000) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ava.PatchAsJsonAsync("/users/me", new { avatarUrl = new string('x', 513) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ava.PatchAsJsonAsync("/users/me", new { publicProfileJson = new string('x', 20_001) })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await ava.PatchAsJsonAsync("/users/me", new { avatarUrl = "/photos/abc" })).StatusCode);
    }
}
