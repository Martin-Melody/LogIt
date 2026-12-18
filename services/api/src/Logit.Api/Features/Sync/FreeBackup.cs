using Logit.Api.Data.Entities;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;

namespace Logit.Api.Features.Sync;

/// Free accounts back up one phone (decision A, 2026-11-17): the /sync endpoints that need Pro
/// also let a Free account through from the phone that holds its backup. The phone sends a
/// stable id in the X-Logit-Device header, which marks the request as coming from a phone. An
/// updated app also holds a key the server issued when the backup moved to it (X-Logit-Backup-Key,
/// stored here only as a hash), so typing someone else's device id doesn't borrow the backup, and
/// the key outlives sign-outs, sign-ins and token refreshes on that phone. An installed app that
/// sends only the id keeps the claim it has, for that id, until it adopts a key. The first phone
/// to back up holds it, and signing in on another phone moves it there (asking first). Syncing
/// several phones and the web dashboard stay Pro. Self-hosted servers include everything and never get here.
public static class FreeBackup
{
    public const string DeviceHeader = "X-Logit-Device";
    /// The key the phone holds, or NoKey from an updated app that has none yet. Absent from older apps.
    public const string KeyHeader = "X-Logit-Backup-Key";
    public const string NoKey = "none";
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
        /// This phone takes the backup (nobody holds it, or an updated app swaps its old claim for a key).
        Claim,
        /// Another phone holds the backup.
        OtherDevice,
    }

    public static Decision Check(User user, UserTier minimumTier, PathString path, string? deviceId, string? key)
    {
        if (minimumTier != UserTier.Pro || user.Tier >= UserTier.Pro) return Decision.NotApplicable;
        if (!path.StartsWithSegments("/sync")) return Decision.NotApplicable;
        var device = Normalize(deviceId);
        if (device is null) return Decision.NotApplicable;
        if (user.BackupDeviceId is null) return Decision.Claim;
        if (user.BackupKeyHash is { } hash) return key is not null && Hash(key) == hash ? Decision.Allowed : Decision.OtherDevice;
        // A claim made by an app that sends only the id: that id still holds it, and an updated app asks for a key.
        if (user.BackupDeviceId != device) return Decision.OtherDevice;
        return key is null ? Decision.Allowed : Decision.Claim;
    }

    /// Makes this phone the holder. Returns the key the phone must keep and send from now on
    /// (null for an app that doesn't know keys: its claim is the id alone).
    public static string? MoveTo(User user, string? deviceId, string? key)
    {
        var device = Normalize(deviceId);
        if (device is null) return null;
        user.BackupDeviceId = device;
        var issued = key is null ? null : Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        user.BackupKeyHash = issued is null ? null : Hash(issued);
        return issued;
    }

    /// Signing in on a phone: the phone that already holds the backup keeps it (and its key); any other takes it.
    public static string? SignIn(User user, string? deviceId, string? key)
    {
        var device = Normalize(deviceId);
        if (device is not null && device == user.BackupDeviceId && (user.BackupKeyHash is not null || key is null)) return null;
        return MoveTo(user, deviceId, key);
    }

    private static string Hash(string key) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key)));

    public static string? Normalize(string? deviceId)
    {
        var trimmed = deviceId?.Trim();
        if (string.IsNullOrEmpty(trimmed)) return null;
        return trimmed.Length > MaxDeviceIdLength ? trimmed[..MaxDeviceIdLength] : trimmed;
    }
}
