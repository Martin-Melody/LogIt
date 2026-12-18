using Logit.Api.Data.Entities;
using Logit.Api.Features.Sync;
using Microsoft.AspNetCore.Http;

namespace Logit.Api.Tests;

/// Free accounts back up one phone (Features/Sync/FreeBackup.cs).
public class FreeBackupTests
{
    private static User Free(string? device = null, string? keyHash = null) => new() { Tier = UserTier.Free, BackupDeviceId = device, BackupKeyHash = keyHash };

    /// A Free account whose backup was moved to "phone-a" by an updated app; returns the key it was given.
    private static (User user, string key) Keyed()
    {
        var user = Free();
        return (user, FreeBackup.MoveTo(user, "phone-a", FreeBackup.NoKey)!);
    }

    [Fact]
    public void The_first_phone_to_back_up_claims_the_backup()
    {
        Assert.Equal(FreeBackup.Decision.Claim, FreeBackup.Check(Free(), UserTier.Pro, "/sync/splits", "phone-a", null));
    }

    [Fact]
    public void The_phone_holding_the_key_is_let_through_whatever_session_it_signs_in_with()
    {
        var (user, key) = Keyed();
        Assert.Equal(FreeBackup.Decision.Allowed, FreeBackup.Check(user, UserTier.Pro, "/sync/sessions", "phone-a", key));
    }

    [Fact]
    public void Another_phone_is_refused_whatever_id_it_sends()
    {
        var (user, key) = Keyed();
        Assert.Equal(FreeBackup.Decision.OtherDevice, FreeBackup.Check(user, UserTier.Pro, "/sync/sessions", "phone-b", FreeBackup.NoKey));
        Assert.Equal(FreeBackup.Decision.OtherDevice, FreeBackup.Check(user, UserTier.Pro, "/sync/sessions", "phone-a", FreeBackup.NoKey)); // the id alone is not enough
        Assert.Equal(FreeBackup.Decision.OtherDevice, FreeBackup.Check(user, UserTier.Pro, "/sync/sessions", "phone-a", null));
        Assert.Equal(FreeBackup.Decision.OtherDevice, FreeBackup.Check(user, UserTier.Pro, "/sync/sessions", "phone-b", "wrong" + key));
        Assert.Equal(FreeBackup.Decision.OtherDevice, FreeBackup.Check(Free("phone-a"), UserTier.Pro, "/sync/sessions", "phone-b", null));
    }

    [Fact]
    public void An_older_app_with_a_claim_made_by_its_id_keeps_it_until_an_updated_app_adopts_a_key()
    {
        Assert.Equal(FreeBackup.Decision.Allowed, FreeBackup.Check(Free("phone-a"), UserTier.Pro, "/sync/sessions", "phone-a", null));
        Assert.Equal(FreeBackup.Decision.Claim, FreeBackup.Check(Free("phone-a"), UserTier.Pro, "/sync/sessions", "phone-a", FreeBackup.NoKey));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Without_a_device_id_the_plan_decides_so_the_web_dashboard_stays_pro(string? device)
    {
        Assert.Equal(FreeBackup.Decision.NotApplicable, FreeBackup.Check(Free(), UserTier.Pro, "/sync/splits", device, null));
    }

    [Fact]
    public void Only_sync_routes_count_as_backup()
    {
        Assert.Equal(FreeBackup.Decision.NotApplicable, FreeBackup.Check(Free(), UserTier.Pro, "/insights/charts", "phone-a", null));
    }

    [Fact]
    public void Paid_plans_and_studio_only_endpoints_are_left_to_the_plan_check()
    {
        var pro = new User { Tier = UserTier.Pro };
        Assert.Equal(FreeBackup.Decision.NotApplicable, FreeBackup.Check(pro, UserTier.Pro, "/sync/splits", "phone-a", null));
        Assert.Equal(FreeBackup.Decision.NotApplicable, FreeBackup.Check(Free(), UserTier.Studio, "/sync/splits", "phone-a", null));
    }

    [Fact]
    public void Signing_in_on_a_phone_moves_the_backup_there_but_the_phone_holding_it_keeps_its_key()
    {
        var user = Free("phone-a");
        var key = FreeBackup.MoveTo(user, "phone-b", FreeBackup.NoKey);
        Assert.NotNull(key);
        Assert.Equal("phone-b", user.BackupDeviceId);

        Assert.Null(FreeBackup.SignIn(user, "phone-b", FreeBackup.NoKey)); // the same phone: nothing changes
        Assert.Equal(FreeBackup.Decision.Allowed, FreeBackup.Check(user, UserTier.Pro, "/sync/sessions", "phone-b", key));

        Assert.Null(FreeBackup.MoveTo(user, null, FreeBackup.NoKey)); // the web: nothing moves
        Assert.Equal("phone-b", user.BackupDeviceId);
        Assert.Null(FreeBackup.MoveTo(Free(), "phone-a", null)); // an older app gets no key, only the id
    }

    [Fact]
    public void Device_ids_are_trimmed_and_capped()
    {
        Assert.Equal("abc", FreeBackup.Normalize("  abc "));
        Assert.Equal(64, FreeBackup.Normalize(new string('x', 100))!.Length);
    }
}
