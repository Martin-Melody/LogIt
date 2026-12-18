using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Tests;

/// Security audit F7: a Free account's one backup phone is a signed-in session the server issued,
/// not a value the client types into X-Logit-Device (which is only a label and the "this is a phone" marker).
public class FreeBackupSessionTests
{
    private static async Task<HttpClient> Phone(ApiFactory api, string device, bool ask = true)
    {
        var http = api.CreateClient();
        http.DefaultRequestHeaders.Add("X-Logit-Device", device);
        var res = await http.PostAsJsonAsync("/auth/login", new { usernameOrEmail = "fay", password = "Passw0rd!long", askBeforeMovingBackup = ask });
        res.EnsureSuccessStatusCode();
        var body = await res.Content.ReadFromJsonAsync<JsonElement>(ApiFactory.Json);
        http.DefaultRequestHeaders.Authorization = new("Bearer", body.GetProperty("accessToken").GetString());
        return http;
    }

    private static Task<HttpResponseMessage> Backup(HttpClient phone, string? claimedDevice = null)
    {
        var req = new HttpRequestMessage(HttpMethod.Get, "/sync/sessions?since=0");
        if (claimedDevice is not null) { req.Headers.Remove("X-Logit-Device"); req.Headers.Add("X-Logit-Device", claimedDevice); }
        return phone.SendAsync(req);
    }

    [Fact]
    public async Task Another_session_cannot_borrow_the_backup_by_sending_the_holders_device_id()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        var a = await Phone(api, "phone-a");
        Assert.Equal(HttpStatusCode.OK, (await Backup(a)).StatusCode);

        var b = await Phone(api, "phone-b"); // asked first, backup stays on phone-a's session
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(b)).StatusCode);
        var lie = await Backup(b, "phone-a"); // the invented header that used to work
        Assert.Equal(HttpStatusCode.Forbidden, lie.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Backup(a)).StatusCode);

        // Move backup here still works, for the session that asks.
        b.DefaultRequestHeaders.Remove("X-Logit-Device"); b.DefaultRequestHeaders.Add("X-Logit-Device", "phone-b");
        Assert.Equal(HttpStatusCode.NoContent, (await b.PostAsync("/sync/backup/here", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Backup(b)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(a)).StatusCode);
    }

    [Fact]
    public async Task An_existing_claim_moves_to_the_first_session_that_presents_it_and_then_binds()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        var a = await Phone(api, "phone-a");
        var b = await Phone(api, "phone-b");
        // As stored before this change: a device id, no session.
        await api.WithDbAsync(async db =>
        {
            var u = await db.Users.SingleAsync(x => x.Username == "fay");
            (u.BackupDeviceId, u.BackupSessionId) = ("phone-a", null);
            await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(b)).StatusCode); // other id
        Assert.Equal(HttpStatusCode.OK, (await Backup(a)).StatusCode); // presents the claimed id: becomes its session
        Assert.Equal(HttpStatusCode.Forbidden, (await Backup(b, "phone-a")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Backup(a)).StatusCode);
    }

    [Fact]
    public async Task Signing_in_again_on_the_same_phone_keeps_the_backup()
    {
        using var api = new ApiFactory();
        await api.SignUpAsync("fay");
        Assert.Equal(HttpStatusCode.OK, (await Backup(await Phone(api, "phone-a"))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Backup(await Phone(api, "phone-a"))).StatusCode);
    }
}
