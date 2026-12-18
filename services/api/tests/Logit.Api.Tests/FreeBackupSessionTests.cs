using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Tests;

/// Security audit F7: typing someone else's X-Logit-Device doesn't borrow a Free backup. The phone that holds it
/// holds a key the server issued (X-Logit-Backup-Key), which survives token refreshes and signing out and in.
public class FreeBackupSessionTests
{
    private sealed record Phone(HttpClient Http, string Device, string? Key);

    /// An updated app signs in (sends the key it has, or "none"); an older one sends only the id (updated: false).
    private static async Task<Phone> SignIn(ApiFactory api, string device, string? key = "none", bool ask = true)
    {
        var http = api.CreateClient();
        http.DefaultRequestHeaders.Add("X-Logit-Device", device);
        if (key is not null) http.DefaultRequestHeaders.Add("X-Logit-Backup-Key", key);
        var res = await http.PostAsJsonAsync("/auth/login", new { usernameOrEmail = "fay", password = "Passw0rd!long", askBeforeMovingBackup = ask });
        res.EnsureSuccessStatusCode();
        var body = await res.Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        http.DefaultRequestHeaders.Authorization = new("Bearer", body.GetProperty("accessToken").GetString());
        var issued = body.TryGetProperty("backupKey", out var k) && k.ValueKind == JsonValueKind.String ? k.GetString() : null;
        return new(http, device, issued ?? (key == "none" ? null : key));
    }

    private static Task<HttpResponseMessage> Backup(Phone phone, string? device = null, string? key = "same")
    {
        var req = new HttpRequestMessage(HttpMethod.Get, "/sync/sessions?since=0");
        req.Headers.Add("X-Logit-Device", device ?? phone.Device);
        var sent = key == "same" ? phone.Key : key;
        if (sent is not null) req.Headers.Add("X-Logit-Backup-Key", sent);
        // The phone's client keeps its own default device header; the request's replaces it.
        phone.Http.DefaultRequestHeaders.Remove("X-Logit-Device");
        phone.Http.DefaultRequestHeaders.Remove("X-Logit-Backup-Key");
        return phone.Http.SendAsync(req);
    }

    [Fact]
    public async Task The_first_phone_is_given_a_key_and_backs_up()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        var a = await SignIn(api, "phone-a");
        Assert.NotNull(a.Key);
        Assert.Equal(HttpStatusCode.OK, (await Backup(a)).StatusCode);
    }

    [Fact]
    public async Task Refreshing_the_token_keeps_the_backup()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        var http = api.CreateClient();
        http.DefaultRequestHeaders.Add("X-Logit-Device", "phone-a");
        http.DefaultRequestHeaders.Add("X-Logit-Backup-Key", "none");
        var login = await (await http.PostAsJsonAsync("/auth/login", new { usernameOrEmail = "fay", password = "Passw0rd!long", askBeforeMovingBackup = true })).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        var key = login.GetProperty("backupKey").GetString();
        var refreshed = await (await http.PostAsJsonAsync("/auth/refresh", new { refreshToken = login.GetProperty("refreshToken").GetString() })).Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        http.DefaultRequestHeaders.Authorization = new("Bearer", refreshed.GetProperty("accessToken").GetString());
        Assert.Equal(HttpStatusCode.OK, (await Backup(new(http, "phone-a", key))).StatusCode);
    }

    [Fact]
    public async Task Signing_out_and_in_on_the_same_phone_keeps_the_backup_for_both_sessions()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        var first = await SignIn(api, "phone-a");
        var again = await SignIn(api, "phone-a", first.Key); // the app sends the key it kept
        Assert.Equal(HttpStatusCode.OK, (await Backup(again)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Backup(first)).StatusCode);
        var withoutKey = await SignIn(api, "phone-a", "none"); // even a sign-in that forgot to send it doesn't move it
        Assert.Equal(HttpStatusCode.OK, (await Backup(again)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Backup(withoutKey, key: first.Key)).StatusCode);
    }

    [Fact]
    public async Task A_different_phone_is_refused_whatever_it_sends_until_it_takes_the_backup_over()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        var a = await SignIn(api, "phone-a");
        var b = await SignIn(api, "phone-b"); // asked first, backup stays on phone-a
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(b)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(b, device: "phone-a", key: "none")).StatusCode); // the id alone
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(b, device: "phone-a", key: "guess")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Backup(a)).StatusCode);

        var req = new HttpRequestMessage(HttpMethod.Post, "/sync/backup/here");
        req.Headers.Add("X-Logit-Device", "phone-b");
        req.Headers.Add("X-Logit-Backup-Key", "none");
        var moved = await b.Http.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, moved.StatusCode);
        var keyB = (await moved.Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json)).GetProperty("backupKey").GetString();
        Assert.Equal(HttpStatusCode.OK, (await Backup(b, key: keyB)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(a)).StatusCode);
    }

    [Fact]
    public async Task An_older_app_with_a_claim_made_by_its_id_still_works_and_an_invented_id_does_not()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        var old = await SignIn(api, "phone-a", key: null); // sends only X-Logit-Device
        Assert.Null(old.Key);
        Assert.Equal(HttpStatusCode.OK, (await Backup(old)).StatusCode);
        var other = await SignIn(api, "phone-b", key: null);
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(other)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(other, device: "invented")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Backup(old)).StatusCode);

        // The phone updates: it sends "none" with the same id, the claim is kept and a key comes back on the response.
        var res = await Backup(old, key: "none");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var key = res.Headers.GetValues("X-Logit-Backup-Key").Single();
        Assert.Equal(HttpStatusCode.OK, (await Backup(old, key: key)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(old, key: null)).StatusCode); // now bound to the key
    }

    [Fact]
    public async Task An_account_from_before_keys_stays_with_its_phone()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        var a = await SignIn(api, "phone-b", key: null);
        await api.WithDbAsync(async db =>
        {
            var u = await db.Users.SingleAsync(x => x.Username == "fay");
            (u.BackupDeviceId, u.BackupKeyHash) = ("phone-a", null);
            await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(a)).StatusCode); // another id
        Assert.Equal(HttpStatusCode.OK, (await Backup(a, device: "phone-a", key: null)).StatusCode);
    }
}
