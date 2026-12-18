using Logit.Api.Data.Entities;
using Logit.Api.Features.Sync;
using Microsoft.AspNetCore.Http;

namespace Logit.Api.Tests;

/// Free accounts back up one phone (Features/Sync/FreeBackup.cs).
public class FreeBackupTests
{
    private static readonly Guid Sid = Guid.NewGuid();
    private static User Free(string? device = null, Guid? session = null) => new() { Tier = UserTier.Free, BackupDeviceId = device, BackupSessionId = session };

    [Fact]
    public void The_first_phone_to_back_up_claims_the_backup()
    {
        Assert.Equal(FreeBackup.Decision.Claim, FreeBackup.Check(Free(), UserTier.Pro, "/sync/splits", "phone-a", Sid));
    }

    [Fact]
    public void The_phone_holding_the_backup_is_let_through()
    {
        Assert.Equal(FreeBackup.Decision.Allowed, FreeBackup.Check(Free("phone-a", Sid), UserTier.Pro, "/sync/sessions", "phone-a", Sid));
    }

    [Fact]
    public void Another_phone_is_refused_whatever_id_it_sends()
    {
        Assert.Equal(FreeBackup.Decision.OtherDevice, FreeBackup.Check(Free("phone-a"), UserTier.Pro, "/sync/sessions", "phone-b", Sid));
        Assert.Equal(FreeBackup.Decision.OtherDevice, FreeBackup.Check(Free("phone-a", Guid.NewGuid()), UserTier.Pro, "/sync/sessions", "phone-a", Sid));
    }

    [Fact]
    public void A_stored_device_id_with_no_session_goes_to_the_session_that_sends_it()
    {
        Assert.Equal(FreeBackup.Decision.Claim, FreeBackup.Check(Free("phone-a"), UserTier.Pro, "/sync/sessions", "phone-a", Sid));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Without_a_device_id_the_plan_decides_so_the_web_dashboard_stays_pro(string? device)
    {
        Assert.Equal(FreeBackup.Decision.NotApplicable, FreeBackup.Check(Free(), UserTier.Pro, "/sync/splits", device, Sid));
    }

    [Fact]
    public void Only_sync_routes_count_as_backup()
    {
        Assert.Equal(FreeBackup.Decision.NotApplicable, FreeBackup.Check(Free(), UserTier.Pro, "/insights/charts", "phone-a", Sid));
    }

    [Fact]
    public void Paid_plans_and_studio_only_endpoints_are_left_to_the_plan_check()
    {
        var pro = new User { Tier = UserTier.Pro };
        Assert.Equal(FreeBackup.Decision.NotApplicable, FreeBackup.Check(pro, UserTier.Pro, "/sync/splits", "phone-a", Sid));
        Assert.Equal(FreeBackup.Decision.NotApplicable, FreeBackup.Check(Free(), UserTier.Studio, "/sync/splits", "phone-a", Sid));
    }

    [Fact]
    public void Signing_in_on_a_phone_moves_the_backup_there()
    {
        var user = Free("phone-a");
        FreeBackup.MoveTo(user, "phone-b", Sid);
        Assert.Equal(("phone-b", Sid), (user.BackupDeviceId, user.BackupSessionId));

        FreeBackup.MoveTo(user, null, Guid.NewGuid()); // the web: nothing moves
        Assert.Equal(("phone-b", Sid), (user.BackupDeviceId, user.BackupSessionId));
    }

    [Fact]
    public void Device_ids_are_trimmed_and_capped()
    {
        Assert.Equal("abc", FreeBackup.Normalize("  abc "));
        Assert.Equal(64, FreeBackup.Normalize(new string('x', 100))!.Length);
    }
}
