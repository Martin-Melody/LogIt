using System.Security.Claims;
using System.Security.Cryptography;
using Logit.Api.Data;
using Logit.Api.Data.Entities;
using Logit.Api.Features.Email;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Features.Auth;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/auth").WithTags("Auth");

        group.MapPost("/register", Register).RequireRateLimiting(Registration.RateLimitPolicy);
        group.MapGet("/registration", GetRegistrationInfo);
        group.MapPost("/login", Login).RequireRateLimiting(Registration.LoginRateLimitPolicy);
        group.MapPost("/refresh", Refresh);
        group.MapPost("/revoke", Revoke).RequireAuthorization();
        group.MapDelete("/account", DeleteAccount).RequireAuthorization();
        group.MapGet("/account/coaching", ClosingPreview).RequireAuthorization();
        group.MapPost("/change-password", ChangePassword).RequireAuthorization();
        group.MapPost("/forgot-password", ForgotPassword).RequireRateLimiting(Registration.ResetRateLimitPolicy);
        group.MapPost("/reset-password", ResetPassword).RequireRateLimiting(Registration.ResetRateLimitPolicy);
        PairingEndpoints.Map(group);
        SessionEndpoints.Map(group);
    }

    public const int MinPasswordLength = 8;

    private static IResult? WeakPassword(string? password) => (password?.Length ?? 0) < MinPasswordLength
        ? Results.BadRequest(new { error = $"Passwords need at least {MinPasswordLength} characters.", code = "weak_password", field = "password" })
        : null;

    private static async Task<IResult> Register(
        [FromBody] RegisterRequest req,
        AppDbContext db,
        TokenService tokens,
        IConfiguration config,
        HttpRequest httpRequest,
        Admin.AdminKeys keys,
        ILoggerFactory loggers)
    {
        // Setting a server up: the server's ADMIN_KEY instead of an invite makes this account the
        // admin. Checked first (with the key's lockout), so a wrong key creates nothing.
        var withKey = !string.IsNullOrWhiteSpace(req.AdminKey);
        if (withKey)
        {
            if (keys.Guard is null)
                return Results.Json(new { error = "This server has no admin key set." }, statusCode: StatusCodes.Status403Forbidden);
            if (Admin.AdminEndpoints.CheckKey(keys.Guard, req.AdminKey!.Trim(), httpRequest.HttpContext,
                    loggers.CreateLogger("Logit.Admin"), StatusCodes.Status403Forbidden) is { } refused)
                return refused;
        }

        if (WeakPassword(req.Password) is { } weak) return weak;

        var normalizedUsername = string.IsNullOrWhiteSpace(req.Username)
            ? await Usernames.PickFreeAsync(db, req.DisplayName, req.Email)
            : req.Username.Trim().ToLowerInvariant();
        var normalizedEmail = req.Email.Trim().ToLowerInvariant();

        // The sign-up form says letters, numbers and underscores: a space or a dot breaks
        // @mentions and profile links, so the server holds to it too.
        if (!Usernames.IsValid(normalizedUsername))
            return Results.BadRequest(new { error = "Usernames are 3–30 letters, numbers or underscores.", code = "bad_username", field = "username" });

        if (await db.Users.AnyAsync(u => u.Username == normalizedUsername))
            return Results.Conflict(new { error = "Username already taken." });

        if (await db.Users.AnyAsync(u => u.Email == normalizedEmail))
            return Results.Conflict(new { error = "Email already registered." });

        Guid? inviteId = null;
        if (!withKey && await Registration.GetModeAsync(db, config) == RegistrationMode.Invite)
        {
            if (string.IsNullOrWhiteSpace(req.InviteCode))
                return Results.Json(
                    new { error = "This server is invite-only. Ask its admin for an invite code.", code = "invite_required" },
                    statusCode: StatusCodes.Status403Forbidden);
            inviteId = await Registration.TryClaimAsync(db, req.InviteCode, DateTime.UtcNow);
            if (inviteId is null)
                return Results.Json(
                    new { error = "That invite code isn't valid, has expired or has been used up.", code = "invite_invalid" },
                    statusCode: StatusCodes.Status403Forbidden);
        }

        var user = new User
        {
            Username = normalizedUsername,
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password),
            DisplayName = string.IsNullOrWhiteSpace(req.DisplayName) ? normalizedUsername : req.DisplayName.Trim(),
            InviteId = inviteId,
            IsAdmin = withKey,
            // New accounts start in Discover (they can turn it off in Social settings); older
            // accounts are asked once, see User.ShowInDiscover.
            ShowInDiscover = true,
            // Private until they choose otherwise (Martin, 2026-12-01; mock-up B4). Social:NewAccountsPrivate=false
            // brings back the old start, public and on the web (test servers, or a self-hosted one that wants it).
            IsPrivate = config.GetValue("Social:NewAccountsPrivate", true),
        };
        user.ShowOnWeb = !user.IsPrivate;

        // The phone signing in holds a Free account's backup from now on (FreeBackup).
        var refresh = tokens.CreateRefreshToken(user.Id, DeviceLabel.From(httpRequest));
        var backupKey = Sync.FreeBackup.MoveTo(user, httpRequest.Headers[Sync.FreeBackup.DeviceHeader], httpRequest.Headers[Sync.FreeBackup.KeyHeader]);
        user.RefreshTokens.Add(refresh);

        db.Users.Add(user);
        if (withKey) Admin.AdminLog.Add(db, new Admin.AdminActor(user.Id, user.Username), "admin.claim", user, "set the server up");
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException) when (inviteId is { } id)
        {
            // e.g. someone took the username a moment ago: give the invite's use back.
            await Registration.ReleaseAsync(db, id);
            throw;
        }

        return Results.Ok(BuildAuthResponse(user, refresh, tokens, config) with { BackupKey = backupKey });
    }

    private static async Task<IResult> GetRegistrationInfo(IConfiguration config, AppDbContext db, Admin.AdminKeys keys) =>
        Results.Ok(new RegistrationInfo(
            Registration.ModeName(await Registration.GetModeAsync(db, config)),
            config.GetValue<bool>("Deployment:SelfHosted"),
            Setup: keys.Guard is not null && !await db.Users.AnyAsync(u => u.IsAdmin)));

    /// The same answer for an unknown account and a wrong password, so sign-in can't be used to
    /// find out which usernames or emails exist. It carries a message: over HTTP/2 a bare 401 has
    /// no status text, and the app had nothing to show.
    private static IResult WrongCredentials() =>
        Results.Json(
            new { error = "That username or password isn't right.", code = "invalid_credentials" },
            statusCode: StatusCodes.Status401Unauthorized);

    private static async Task<IResult> Login(
        [FromBody] LoginRequest req,
        AppDbContext db,
        TokenService tokens,
        IConfiguration config,
        ILoggerFactory loggerFactory,
        HttpRequest httpRequest,
        LoginLockout lockout)
    {
        var identifier = req.UsernameOrEmail.Trim().ToLowerInvariant();
        var now = DateTime.UtcNow;
        var pair = $"{identifier}|{httpRequest.HttpContext.Connection.RemoteIpAddress}";
        if (lockout.LockedUntil(pair, now) is { } until)
        {
            var minutes = Math.Max(1, (int)Math.Ceiling((until - now).TotalMinutes));
            httpRequest.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling((until - now).TotalSeconds)).ToString();
            return Results.Json(
                new { error = $"Too many wrong passwords. Try again in {minutes} min, or reset your password.", code = "too_many_attempts" },
                statusCode: StatusCodes.Status429TooManyRequests);
        }

        var user = await db.Users.FirstOrDefaultAsync(u =>
            u.Username == identifier || u.Email == identifier);

        // The response doesn't say which one it was; the log does, for "I can't sign in" help.
        // The typed identifier isn't logged (it may be an email address).
        // Sandbox sample clients have no password anyone knows; nobody signs in as one.
        if (user is null || user.IsSample)
        {
            lockout.RecordFailure(pair, now);
            loggerFactory.CreateLogger("Logit.Auth").LogInformation("Login failed: no such account");
            return WrongCredentials();
        }
        if (!BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
        {
            if (lockout.RecordFailure(pair, now))
                loggerFactory.CreateLogger("Logit.Auth").LogWarning("Login: user {UserId} locked out from one address after {Count} wrong passwords", user.Id, LoginLockout.MaxWrongPasswords);
            loggerFactory.CreateLogger("Logit.Auth").LogInformation("Login failed: wrong password for user {UserId}", user.Id);
            return WrongCredentials();
        }
        lockout.Clear(pair);

        // Other devices keep their tokens: signing in on a second phone must not sign the
        // first one out. Every token is revoked only on a password reset (ResetPassword).
        // The phone signing in holds a Free account's backup from now on (FreeBackup), unless
        // another phone holds it and the app asks first (decision D5, bug hunt 12.1).
        var device = Sync.FreeBackup.Normalize(httpRequest.Headers[Sync.FreeBackup.DeviceHeader]);
        var elsewhere = req.AskBeforeMovingBackup
            && !config.GetValue<bool>("Deployment:SelfHosted")
            && user.Tier == UserTier.Free
            && device is not null && user.BackupDeviceId is not null && user.BackupDeviceId != device;
        var refresh = tokens.CreateRefreshToken(user.Id, DeviceLabel.From(httpRequest));
        var backupKey = elsewhere ? null : Sync.FreeBackup.SignIn(user, device, httpRequest.Headers[Sync.FreeBackup.KeyHeader]);
        db.RefreshTokens.Add(refresh);
        await db.SaveChangesAsync();

        return Results.Ok(BuildAuthResponse(user, refresh, tokens, config) with { BackupElsewhere = elsewhere, BackupKey = backupKey });
    }

    private static async Task<IResult> Refresh(
        [FromBody] RefreshRequest req,
        AppDbContext db,
        TokenService tokens,
        IConfiguration config,
        ILoggerFactory loggerFactory)
    {
        var stored = await db.RefreshTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.Token == req.RefreshToken);

        if (stored is null || !stored.IsActive)
        {
            var log = loggerFactory.CreateLogger("Logit.Auth");
            if (stored is null)
                log.LogInformation("Refresh rejected: unknown token");
            else if (stored.RevokedAt is not null)
            {
                // Reuse of a revoked token is two refreshes racing on one device (a lost reply on gym Wi-Fi)
                // far more often than a copied token: refuse this one and leave the session's newer token alone.
                log.LogWarning("Refresh rejected: token for user {UserId} was already used or revoked at {RevokedAt:o}",
                    stored.UserId, stored.RevokedAt);
            }
            else
                log.LogInformation("Refresh rejected: token for user {UserId} expired", stored.UserId);
            return Results.Unauthorized();
        }

        // Rotate: revoke old, issue new
        stored.RevokedAt = DateTime.UtcNow;
        var next = tokens.CreateRefreshToken(stored.UserId, previous: stored);
        db.RefreshTokens.Add(next);
        await db.SaveChangesAsync();

        return Results.Ok(BuildAuthResponse(stored.User, next, tokens, config));
    }

    private static async Task<IResult> Revoke(
        [FromBody] RevokeRequest req,
        AppDbContext db,
        ClaimsPrincipal caller)
    {
        var userId = caller.GetUserId();
        var stored = await db.RefreshTokens.FirstOrDefaultAsync(t =>
            t.Token == req.RefreshToken && t.UserId == userId);

        if (stored is null) return Results.NotFound();

        stored.RevokedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();

        return Results.NoContent();
    }

    private static async Task<IResult> DeleteAccount(
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] DeleteAccountRequest? req,
        AppDbContext db,
        ClaimsPrincipal caller,
        Photos.IPhotoStore store,
        Coach.CoachingEnd coaching,
        Coach.Payments.ICoachStripe stripe,
        ILoggerFactory loggerFactory,
        CancellationToken ct)
    {
        var userId = caller.GetUserId();
        var user = await db.Users.FindAsync([userId], ct);
        if (user is null) return Results.NotFound();

        // Re-authenticate before destroying the account. This is a guardrail against
        // deleting the wrong account: a client whose displayed identity has drifted from
        // the token it actually holds (stale cache, cross-tab login) will send the
        // password for the account the user *thinks* they're on, which won't match this
        // token's user — so the delete is rejected instead of nuking someone else.
        if (string.IsNullOrEmpty(req?.Password))
            return Results.BadRequest(new { error = "Enter your password to delete your account." });

        if (!BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
            return Results.BadRequest(new { error = "Password is incorrect." });

        // Coaching first: deleting the account removes the rows that say who pays whom, so a
        // plan left running in Stripe would go on charging with nothing in LogIt to stop it.
        if (req.Message is { Length: > 2000 })
            return Results.BadRequest(new { error = "Keep the message to your clients under 2,000 characters." });
        if (req.RefundCents?.Values.Any(c => c < 0) == true)
            return Results.BadRequest(new { error = "A refund can't be less than nothing." });
        var rule = req.Refunds switch
        {
            null or "unused" => Coach.Payments.RefundRule.Unused,
            "full" => Coach.Payments.RefundRule.Full,
            "none" => Coach.Payments.RefundRule.None,
            _ => null,
        };
        if (rule is null) return Results.BadRequest(new { error = "Refunds must be unused, full or none." });
        var refunds = new Coach.AccountRefunds(rule, req.RefundCents);
        var stuck = await coaching.EndAllForAccountAsync(user, refunds, req.Message, DateTime.UtcNow, ct);
        if (stuck.Count > 0)
            return Results.Conflict(new
            {
                error = $"Stripe couldn't stop the payments for {string.Join(", ", stuck)}, so your account wasn't deleted. Try again in a few minutes.",
                people = stuck,
            });

        // Their own LogIt plan: cancel the Stripe one now, or it keeps charging a card nobody can reach.
        // Google Play and Apple can't be cancelled from here (the dialogs tell the person). Stripe being
        // down must not keep someone from deleting their account.
        var stripePlans = await db.BillingSubscriptions.Where(s => s.UserId == user.Id && s.Source == SubscriptionSource.Stripe
            && (s.State == SubscriptionState.Active || s.State == SubscriptionState.GracePeriod || s.State == SubscriptionState.OnHold || s.State == SubscriptionState.Paused))
            .Select(s => s.ExternalId).ToListAsync(ct);
        foreach (var plan in stripePlans)
        {
            try { await stripe.CancelNowAsync(null, plan, ct); }
            catch (Exception ex) { loggerFactory.CreateLogger("Logit.Auth").LogWarning(ex, "Account deletion: couldn't cancel Stripe subscription {SubscriptionId}", plan); }
        }

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await Admin.AdminLog.ForgetAsync(db, user.Id);
        await Sandbox.SandboxEndpoints.RemoveAllAsync(db, user.Id);
        await Social.GroupEndpoints.ForgetAsync(db, store, user.Id);
        // Rows that name the person without a foreign key, so they'd keep a stale id (or a coach's notes about a client).
        await db.PlanSuggestions.Where(s => s.ClientId == user.Id || s.CoachId == user.Id).ExecuteDeleteAsync(ct);
        await db.Reports.Where(r => r.TargetType == ReportTargetType.User && r.TargetId == user.Id).ExecuteDeleteAsync(ct);
        await db.Reports.Where(r => r.ReviewerId == user.Id).ExecuteUpdateAsync(s => s.SetProperty(r => r.ReviewerId, (Guid?)null), ct);
        await db.SyncedInsightCharts.Where(c => c.SentByUserId == user.Id).ExecuteUpdateAsync(s => s.SetProperty(c => c.SentByUserId, (Guid?)null), ct);
        await db.PairingRequests.Where(p => p.ApprovedUserId == user.Id).ExecuteUpdateAsync(s => s.SetProperty(p => p.ApprovedUserId, (Guid?)null), ct);
        foreach (var plugin in await db.HostedPlugins.Include(p => p.Releases).Where(p => p.OwnerId == user.Id).ToListAsync(ct))
            await Plugins.PluginPublishing.RetireAsync(db, plugin); // the id stays taken
        db.Users.Remove(user);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return Results.NoContent();
    }

    /// What deleting this account would end (K5, K6): the people it coaches and its coaches.
    private static async Task<IResult> ClosingPreview(ClaimsPrincipal caller, Coach.CoachingEnd coaching, CancellationToken ct) =>
        Results.Ok(await coaching.PreviewAsync(caller.GetUserId(), DateTime.UtcNow, ct));

    internal static AuthResponse BuildAuthResponse(User user, RefreshToken refresh, TokenService tokens, IConfiguration config) =>
        new(
            tokens.CreateAccessToken(user, sessionId: refresh.SessionKey),
            refresh.Token,
            new UserDto(user.Id, user.Username, user.DisplayName, user.AvatarUrl, user.Tier.ToString(), user.OnboardingCompleted),
            config.GetValue<bool>("Deployment:SelfHosted")
        );

    private static async Task<IResult> ChangePassword(
        [FromBody] ChangePasswordRequest req,
        ClaimsPrincipal caller,
        AppDbContext db)
    {
        var userId = caller.GetUserId();
        var user = await db.Users.FindAsync(userId);
        if (user is null) return Results.NotFound();

        if (!BCrypt.Net.BCrypt.Verify(req.CurrentPassword, user.PasswordHash))
            return Results.BadRequest(new { error = "Current password is incorrect." });
        if (WeakPassword(req.NewPassword) is { } weak) return weak;

        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
        user.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();

        return Results.NoContent();
    }

    private static async Task<IResult> ForgotPassword(
        [FromBody] ForgotPasswordRequest req,
        AppDbContext db,
        IEmailSender email,
        IConfiguration config)
    {
        // Always return 200 regardless of whether the email matched — avoids leaking which
        // addresses have accounts.
        if (!email.IsConfigured)
            return Results.Ok(new { error = "Password reset by email isn't configured on this server. Contact your administrator." });

        var normalizedEmail = req.Email.Trim().ToLowerInvariant();
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == normalizedEmail && !u.IsSample);
        if (user is null) return Results.Ok();

        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        db.PasswordResetTokens.Add(new PasswordResetToken
        {
            UserId = user.Id,
            Token = token,
            ExpiresAt = DateTime.UtcNow.AddHours(1),
        });
        await db.SaveChangesAsync();

        var webOrigin = config["Web:Origin"] ?? "http://localhost:3000";
        var resetUrl = $"{webOrigin}/reset-password?token={token}";
        await email.SendAsync(
            user.Email,
            "Reset your Logit password",
            $"Someone requested a password reset for your Logit account.\n\n" +
            $"Reset your password: {resetUrl}\n\n" +
            $"This link expires in 1 hour. If you didn't request this, you can ignore this email."
        );

        return Results.Ok();
    }

    private static async Task<IResult> ResetPassword(
        [FromBody] ResetPasswordRequest req,
        AppDbContext db)
    {
        var stored = await db.PasswordResetTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.Token == req.Token);

        if (stored is null || !stored.IsValid)
            return Results.BadRequest(new { error = "This reset link is invalid or has expired." });
        if (WeakPassword(req.NewPassword) is { } weak) return weak;

        stored.User.PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
        stored.User.UpdatedAt = DateTime.UtcNow;
        stored.UsedAt = DateTime.UtcNow;

        // Force re-login everywhere, standard practice after a password reset.
        var activeTokens = await db.RefreshTokens
            .Where(t => t.UserId == stored.UserId && t.RevokedAt == null)
            .ToListAsync();
        var now = DateTime.UtcNow;
        foreach (var t in activeTokens) t.RevokedAt = now;

        await db.SaveChangesAsync();
        return Results.NoContent();
    }
}
