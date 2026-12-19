using System.Net;
using System.Net.Http.Json;
using Logit.Api.Data.Entities;

namespace Logit.Api.Tests;

/// Security audit F11: a plugin id that ever had a version can't come back with different code under the
/// same version, and it can't go to someone else.
public class PluginTombstoneTests
{
    private const string Id = "com.alex.swings";
    private const string Source = "export const pluginBundle = { formatVersion: 1, pluginId: \"com.alex.swings\", family: \"widget\", entryExport: \"widget\" };\nexport const widget = { id: \"com.alex.swings\", needs: [\"workouts\"], compute() { return { title: \"x\", body: [] }; } };";
    private const string Manifest = """{"name":"Weekly swings","description":"Swings this week.","needs":["workouts"]}""";

    private static Task<HttpResponseMessage> Create(HttpClient http) =>
        http.PostAsJsonAsync("/plugins/mine", new { pluginId = Id, family = "widget", manifestJson = Manifest, source = Source });
    private static Task<HttpResponseMessage> Publish(HttpClient http, string version) =>
        http.PostAsJsonAsync($"/plugins/mine/{Id}/releases", new { version, listed = false });

    [Fact]
    public async Task A_deleted_plugin_id_stays_with_its_owner_and_only_moves_forward_in_version()
    {
        using var api = new ApiFactory();
        var (alex, _, _) = await api.SignUpAsync("alex", UserTier.Pro);
        var (bea, _, _) = await api.SignUpAsync("bea", UserTier.Pro);
        (await Create(alex)).EnsureSuccessStatusCode();
        (await Publish(alex, "1.2.0")).EnsureSuccessStatusCode();

        var bundle = await alex.GetAsync($"/plugins/r/{Id}/1.2.0/bundle");
        bundle.EnsureSuccessStatusCode();
        Assert.Equal("nosniff", bundle.Headers.GetValues("X-Content-Type-Options").Single());

        (await alex.DeleteAsync($"/plugins/mine/{Id}")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await Create(bea)).StatusCode);

        (await Create(alex)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await Publish(alex, "1.2.0")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Publish(alex, "1.0.0")).StatusCode);
        (await Publish(alex, "1.2.1")).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task A_plugin_id_that_never_published_is_free_again_after_delete()
    {
        using var api = new ApiFactory();
        var (alex, _, _) = await api.SignUpAsync("alex", UserTier.Pro);
        var (bea, _, _) = await api.SignUpAsync("bea", UserTier.Pro);
        (await Create(alex)).EnsureSuccessStatusCode();
        (await alex.DeleteAsync($"/plugins/mine/{Id}")).EnsureSuccessStatusCode();
        (await Create(bea)).EnsureSuccessStatusCode();
    }
}
