using Logit.Api.Data.Entities;
using Microsoft.AspNetCore.Http;

namespace Logit.Api.Features.Sync;

/// Free accounts back up one phone (decision A, 2026-11-17): the /sync endpoints that need Pro
/// also let a Free account through from the phone that holds its backup. The phone sends a
/// stable id in the X-Logit-Device header, which only marks the request as coming from a phone;
/// the backup is held by a signed-in session the server issued (User.BackupSessionId, the "sid"
/// claim), so typing someone else's id doesn't borrow it. The first phone to back up holds it,
/// and signing in on another phone moves it there. Syncing several phones and the web dashboard stay Pro.
/// Self-hosted servers include everything and never get here.
public static class FreeBackup
{
    public const string DeviceHeader = "X-Logit-Device";
    public const string OtherDeviceCode = "backup_other_device";
    public const string OtherDeviceMessage =
        "Your free backup is on another phone. Move it here from the app, or get Pro to back up both.";
    private const int MaxDeviceIdLength = 64;

    public enum Decision
    {
        /// Not a Free backup request: the normal plan check decides.
        NotApplicable,
        /// From the phone that holds this account's backup.
        Allowed,
        /// No phone holds the backup yet: this one takes it.
        Claim,
        /// Another phone holds the backup.
        OtherDevice,
    }

    public static Decision Check(User user, UserTier minimumTier, PathString path, string? deviceId, Guid? sessionId)
    {
        if (minimumTier != UserTier.Pro || user.Tier >= UserTier.Pro) return Decision.NotApplicable;
        if (!path.StartsWithSegments("/sync")) return Decision.NotApplicable;
        var device = Normalize(deviceId);
        if (device is null || sessionId is null) return Decision.NotApplicable;
        if (user.BackupSessionId is { } holder) return holder == sessionId ? Decision.Allowed : Decision.OtherDevice;
        // From before sessions existed: the phone that sends the claimed id becomes the holder.
        if (user.BackupDeviceId is null || user.BackupDeviceId == device) return Decision.Claim;
        return Decision.OtherDevice;
    }

    /// Signing in or up on a phone makes it the one that holds the backup.
    public static void MoveTo(User user, string? deviceId, Guid? sessionId)
    {
        var device = Normalize(deviceId);
        if (device is null || sessionId is null) return;
        (user.BackupDeviceId, user.BackupSessionId) = (device, sessionId);
    }

    public static string? Normalize(string? deviceId)
    {
        var trimmed = deviceId?.Trim();
        if (string.IsNullOrEmpty(trimmed)) return null;
        return trimmed.Length > MaxDeviceIdLength ? trimmed[..MaxDeviceIdLength] : trimmed;
    }
}
