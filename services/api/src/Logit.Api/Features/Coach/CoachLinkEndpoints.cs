using System.Security.Claims;
using Logit.Api.Data;
using Logit.Api.Data.Entities;
using Logit.Api.Features.Auth;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Logit.Api.Features.Coach.Payments;

namespace Logit.Api.Features.Coach;

/// Coach invite links (a coach shares a link, people who open it ask to be coached, the coach
/// accepts) and the client's sharing switches.
public static class CoachLinkEndpoints
{
    public static void Map(RouteGroupBuilder group)
    {
        // Trying Studio, links are real but not live yet (canvas V3): only samples can use them.
        group.MapPost("/links", CreateLink).RequireCoaching();
        group.MapGet("/links", GetLinks).RequireCoaching();
        group.MapPut("/links/{linkId:guid}", EditLink).RequireCoaching();
        group.MapDelete("/links/{linkId:guid}", TurnOffLink).RequireCoaching();

        // Anyone, signed in or not: the link page shows the coach and the package before sign-up.
        group.MapGet("/links/code/{code}", GetLinkByCode).AllowAnonymous();
        group.MapPost("/links/code/{code}/request", RequestCoaching);

        group.MapGet("/requests", GetRequests).RequireTier(UserTier.Studio);
        group.MapPost("/requests/{relationshipId:guid}/accept", AcceptRequest).RequireTier(UserTier.Studio);
        group.MapPost("/requests/{relationshipId:guid}/decline", DeclineRequest).RequireTier(UserTier.Studio);
        group.MapGet("/requests/mine", GetMyRequests);

        group.MapPut("/relationships/{relationshipId:guid}/sharing", UpdateSharing);
    }

    // ── Link state ───────────────────────────────────────────────────────────

    /// "active", "off" (turned off), "expired" or "full". `used` = requests waiting plus
    /// people who joined through the link and are still coached.
    public static string LinkState(CoachInviteLink link, int used, DateTime now) =>
        link.RevokedAt is not null ? "off"
        : link.ExpiresAt is { } e && e <= now ? "expired"
        : link.MaxUses is { } max && used >= max ? "full"
        : "active";

    private static async Task<Dictionary<Guid, (int Joined, int Waiting)>> LinkUse(
        AppDbContext db, IEnumerable<Guid> linkIds)
    {
        var ids = linkIds.ToList();
        var rows = await db.CoachClientRelationships
            .Where(r => r.InviteLinkId != null && ids.Contains(r.InviteLinkId.Value)
                && (r.Status == CoachClientStatus.Active || r.Status == CoachClientStatus.Pending))
            .GroupBy(r => new { r.InviteLinkId, r.Status })
            .Select(g => new { g.Key.InviteLinkId, g.Key.Status, N = g.Count() })
            .ToListAsync();
        return ids.ToDictionary(id => id, id => (
            rows.Where(r => r.InviteLinkId == id && r.Status == CoachClientStatus.Active).Sum(r => r.N),
            rows.Where(r => r.InviteLinkId == id && r.Status == CoachClientStatus.Pending).Sum(r => r.N)));
    }

    /// Everyone who ever asked or paid through each link (canvas L1 "14 asked"), whatever
    /// happened since. LogIt doesn't count who opened a link, only who asked.
    private static async Task<Dictionary<Guid, int>> LinkAsked(AppDbContext db, List<Guid> ids) =>
        (await db.CoachClientRelationships.Where(r => r.InviteLinkId != null && ids.Contains(r.InviteLinkId.Value))
            .GroupBy(r => r.InviteLinkId!.Value).Select(g => new { g.Key, N = g.Count() }).ToListAsync())
            .ToDictionary(x => x.Key, x => x.N);

    private static object LinkDto(CoachInviteLink l, (int Joined, int Waiting) use, DateTime now, int asked = 0, bool live = true, string? programName = null) => new
    {
        joinStraightAway = l.JoinStraightAway,
        programId = l.ProgramId,
        programName,
        programStart = l.ProgramStart,
        programStartsOn = l.ProgramStartsOn,
        asked,
        // Trying Studio: real but not live yet; only sample clients can use it (canvas V3).
        live,
        payAndStart = l.PayAndStart,
        id = l.Id,
        code = Registration.Format(l.Code),
        name = l.Name,
        createdAt = l.CreatedAt,
        expiresAt = l.ExpiresAt,
        maxUses = l.MaxUses,
        joined = use.Joined,
        waiting = use.Waiting,
        state = LinkState(l, use.Joined + use.Waiting, now),
        packageId = l.PackageId,
        packageName = l.Package?.Name,
    };

    /// The names of the coach's programs on links, by ProgramId (a deleted one has none).
    private static async Task<Dictionary<string, string>> ProgramNames(AppDbContext db, Guid coachId, IEnumerable<string?> ids)
    {
        var wanted = ids.OfType<string>().Distinct().ToList();
        if (wanted.Count == 0) return [];
        var rows = await db.CoachPrograms.AsNoTracking()
            .Where(p => p.CoachId == coachId && p.RecipientUserId == null && p.DeletedAtMs == null && wanted.Contains(p.ProgramId))
            .Select(p => new { p.ProgramId, p.DataJson }).ToListAsync();
        return rows.ToDictionary(r => r.ProgramId, r => ProgramInfo(r.DataJson).Name);
    }

    /// HasDays: every workout day of week 1 already has its weekday, so the client has none to pick.
    private static (string Name, int Weeks, bool HasDays) ProgramInfo(string json)
    {
        try
        {
            var p = System.Text.Json.Nodes.JsonNode.Parse(json);
            var days = p?["weeks"]?.AsArray().FirstOrDefault()?["days"]?.AsArray().Where(d => d?["rest"]?.GetValue<bool>() != true).ToList();
            return (p?["name"]?.GetValue<string>() ?? "Program", p?["weeks"]?.AsArray().Count ?? 0, days is { Count: > 0 } && days.All(d => d?["weekday"] is not null));
        }
        catch (Exception e) when (e is System.Text.Json.JsonException or InvalidOperationException) { return ("Program", 0, false); }
    }

    /// Null when the program and its start can go on a link, else the error to answer. An empty
    /// ProgramId takes the program off.
    private static async Task<IResult?> CheckProgram(AppDbContext db, Guid coachId, string? programId, string? start, DateTime? startsOn)
    {
        if (string.IsNullOrEmpty(programId)) return null;
        if (!await db.CoachPrograms.AnyAsync(p => p.CoachId == coachId && p.ProgramId == programId && p.RecipientUserId == null && p.DeletedAtMs == null))
            return Results.BadRequest(new { error = "That program isn't in your programs." });
        if (start is not (null or "join" or "monday" or "date"))
            return Results.BadRequest(new { error = "They start the day they join, the Monday after, or on a date." });
        if (start == "date" && (startsOn is null || startsOn.Value.Date < DateTime.UtcNow.Date.AddDays(-1)))
            return Results.BadRequest(new { error = "Pick a start date that isn't in the past." });
        return null;
    }

    private static void ApplyProgram(CoachInviteLink link, string? programId, string? start, DateTime? startsOn)
    {
        link.ProgramId = string.IsNullOrEmpty(programId) ? null : programId;
        link.ProgramStart = link.ProgramId is null ? null : start ?? "join";
        link.ProgramStartsOn = link.ProgramStart == "date" ? startsOn?.Date : null;
    }

    // ── Coach: manage links ──────────────────────────────────────────────────

    private static async Task<IResult> CreateLink(
        [FromBody] CreateLinkRequest req, ClaimsPrincipal caller, AppDbContext db, IConfiguration config)
    {
        var name = (req.Name ?? "").Trim();
        if (name.Length == 0) return Results.BadRequest(new { error = "Give the link a name." });
        if (name.Length > CoachInviteLinkLimits.MaxNameChars)
            return Results.BadRequest(new { error = $"Keep the name under {CoachInviteLinkLimits.MaxNameChars} characters." });
        if (req.ExpiresInDays is < 1 or > CoachInviteLinkLimits.MaxDays)
            return Results.BadRequest(new { error = $"Expiry must be 1 to {CoachInviteLinkLimits.MaxDays} days." });
        if (req.MaxUses is < 1 or > CoachInviteLinkLimits.MaxUses)
            return Results.BadRequest(new { error = $"Max people must be 1 to {CoachInviteLinkLimits.MaxUses}." });

        if (await CoachPaymentEndpoints.CheckPackageForLink(db, caller.GetUserId(), req.PackageId, req.PayAndStart, default) is { } packageError)
            return packageError;
        if (await CheckProgram(db, caller.GetUserId(), req.ProgramId, req.ProgramStart, req.ProgramStartsOn) is { } programError)
            return programError;

        var now = DateTime.UtcNow;
        string code;
        do { code = Registration.NewCode(); }
        while (await db.CoachInviteLinks.AnyAsync(l => l.Code == code));

        var link = new CoachInviteLink
        {
            CoachId = caller.GetUserId(),
            Code = code,
            Name = name,
            CreatedAt = now,
            ExpiresAt = req.ExpiresInDays is { } d ? now.AddDays(d) : null,
            MaxUses = req.MaxUses,
            PackageId = req.PackageId,
            PayAndStart = req.PayAndStart && req.PackageId is not null,
            JoinStraightAway = req.JoinStraightAway,
        };
        ApplyProgram(link, req.ProgramId, req.ProgramStart, req.ProgramStartsOn);
        db.CoachInviteLinks.Add(link);
        await db.SaveChangesAsync();
        if (link.PackageId is not null) await db.Entry(link).Reference(l => l.Package).LoadAsync();
        var me = await db.Users.FindAsync(caller.GetUserId());
        var names = await ProgramNames(db, link.CoachId, [link.ProgramId]);
        return Results.Ok(LinkDto(link, (0, 0), now, 0, CoachingAccess.CanCoach(me!, config), link.ProgramId is { } pid ? names.GetValueOrDefault(pid) : null));
    }

    /// Change a link (canvas L1 "Edit…"), or switch it on again.
    private static async Task<IResult> EditLink(Guid linkId, [FromBody] EditLinkRequest req, ClaimsPrincipal caller, AppDbContext db, IConfiguration config)
    {
        var coachId = caller.GetUserId();
        var link = await db.CoachInviteLinks.Include(l => l.Package).FirstOrDefaultAsync(l => l.Id == linkId && l.CoachId == coachId);
        if (link is null) return Results.NotFound();
        var name = (req.Name ?? "").Trim();
        if (name.Length == 0) return Results.BadRequest(new { error = "Give the link a name." });
        if (name.Length > CoachInviteLinkLimits.MaxNameChars)
            return Results.BadRequest(new { error = $"Keep the name under {CoachInviteLinkLimits.MaxNameChars} characters." });
        if (req.MaxUses is < 1 or > CoachInviteLinkLimits.MaxUses)
            return Results.BadRequest(new { error = $"Max people must be 1 to {CoachInviteLinkLimits.MaxUses}." });
        if (await CoachPaymentEndpoints.CheckPackageForLink(db, coachId, req.PackageId, req.PayAndStart, default) is { } packageError)
            return packageError;
        // Older apps don't send the program or Join straight away: null leaves them as they are.
        if (req.ProgramId is not null && await CheckProgram(db, coachId, req.ProgramId, req.ProgramStart, req.ProgramStartsOn) is { } programError)
            return programError;
        if (req.ProgramId is not null) ApplyProgram(link, req.ProgramId, req.ProgramStart, req.ProgramStartsOn);
        if (req.JoinStraightAway is { } join) link.JoinStraightAway = join;
        link.Name = name;
        link.ExpiresAt = req.ExpiresAt;
        link.MaxUses = req.MaxUses;
        link.PackageId = req.PackageId;
        link.PayAndStart = req.PayAndStart && req.PackageId is not null;
        if (req.On) link.RevokedAt = null;
        else link.RevokedAt ??= DateTime.UtcNow;
        await db.SaveChangesAsync();
        await db.Entry(link).Reference(l => l.Package).LoadAsync();
        var me = await db.Users.FindAsync(coachId);
        var now = DateTime.UtcNow;
        var asked = await LinkAsked(db, [link.Id]);
        var names = await ProgramNames(db, coachId, [link.ProgramId]);
        return Results.Ok(LinkDto(link, (await LinkUse(db, [link.Id]))[link.Id], now, asked.GetValueOrDefault(link.Id), CoachingAccess.CanCoach(me!, config),
            link.ProgramId is { } pid ? names.GetValueOrDefault(pid) : null));
    }

    private static async Task<IResult> GetLinks(ClaimsPrincipal caller, AppDbContext db, IConfiguration config)
    {
        var coachId = caller.GetUserId();
        var links = await db.CoachInviteLinks.AsNoTracking()
            .Include(l => l.Package)
            .Where(l => l.CoachId == coachId)
            .OrderByDescending(l => l.CreatedAt)
            .ToListAsync();
        var use = await LinkUse(db, links.Select(l => l.Id));
        var asked = await LinkAsked(db, links.Select(l => l.Id).ToList());
        var now = DateTime.UtcNow;
        var me = await db.Users.FindAsync(coachId);
        var live = CoachingAccess.CanCoach(me!, config);
        var names = await ProgramNames(db, coachId, links.Select(l => l.ProgramId));
        return Results.Ok(new { links = links.Select(l => LinkDto(l, use[l.Id], now, asked.GetValueOrDefault(l.Id), live,
            l.ProgramId is { } pid ? names.GetValueOrDefault(pid) : null)) });
    }

    /// Turning a link off stops new requests. Requests already waiting stay for the coach to
    /// answer, and people who joined stay coached.
    private static async Task<IResult> TurnOffLink(Guid linkId, ClaimsPrincipal caller, AppDbContext db)
    {
        var link = await db.CoachInviteLinks.FirstOrDefaultAsync(l => l.Id == linkId && l.CoachId == caller.GetUserId());
        if (link is null) return Results.NotFound();
        link.RevokedAt ??= DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Results.NoContent();
    }

    // ── Anyone: open a link, ask to be coached ───────────────────────────────

    private static async Task<IResult> GetLinkByCode(string code, ClaimsPrincipal caller, AppDbContext db, IConfiguration config)
    {
        var link = await FindLink(db, code);
        if (link is null) return Results.NotFound(new { error = "That link doesn't exist." });

        Guid? me = caller.Identity?.IsAuthenticated == true ? caller.GetUserId() : null;
        var use = (await LinkUse(db, [link.Id]))[link.Id];
        var existing = me is null ? null : await db.CoachClientRelationships.AsNoTracking()
            .Include(r => r.Payment)
            .FirstOrDefaultAsync(r => r.CoachId == link.CoachId && r.ClientId == me);
        var package = link.PaidPackage;
        var account = package is null ? null
            : await db.CoachPaymentAccounts.AsNoTracking().FirstOrDefaultAsync(a => a.CoachId == link.CoachId);
        var template = link.ProgramId is null ? null : await db.CoachPrograms.AsNoTracking().FirstOrDefaultAsync(p =>
            p.CoachId == link.CoachId && p.ProgramId == link.ProgramId && p.RecipientUserId == null && p.DeletedAtMs == null);
        var program = template is null ? ((string Name, int Weeks, bool HasDays)?)null : ProgramInfo(template.DataJson);

        return Results.Ok(new
        {
            // What this link costs; null = free (ask, and the coach accepts).
            package = package is null ? null : new
            {
                name = package.Name,
                description = package.Description,
                amountCents = package.AmountCents,
                currency = package.Currency,
                interval = package.Interval,
                weeks = package.Weeks,
                billing = package.Billing,
            },
            paymentsReady = account is { CardPaymentsActive: true, PaymentsStopped: false },
            // Already paying this coach through LogIt (paying again would charge twice).
            paying = existing is { Status: CoachClientStatus.Active, Payment: { Mode: PaymentModes.Stripe } ep }
                && ep.State != PaymentStates.Ended,
            coach = link.Coach.ToProfileDto(false),
            // "notlive": the coach is trying Studio, so the link only works for their sample clients.
            state = !CoachingAccess.CanCoach(link.Coach, config) ? "notlive" : LinkState(link, use.Joined + use.Waiting, DateTime.UtcNow),
            isSelf = link.CoachId == me,
            // "none", "invited" (the coach already invited you), "requested" or "active".
            relationship = RelationshipState(existing),
            relationshipId = existing is { Status: not CoachClientStatus.Revoked } ? existing.Id : (Guid?)null,
            // A link to ask can have a package picked for them (canvas L1).
            pickedPackageId = link.PayAndStart ? null : link.Package is { Hidden: false } pk ? pk.Id : (Guid?)null,
            // Asking through a free link answers the coach's questions (canvas P2, R1).
            questions = CoachIntake.QuestionsOf(link.Coach),
            spots = await CoachIntake.SpotsAsync(db, link.Coach, DateTime.UtcNow),
            stage = existing is { Status: CoachClientStatus.Pending, RequestedByClient: true } ? existing.RequestStage ?? RequestStages.Asked : null,
            coachedSince = existing is { Status: CoachClientStatus.Active or CoachClientStatus.Paused } ? existing.UpdatedAt : (DateTime?)null,
            otherCoach = me is { } id ? await CoachIntake.OtherCoachAsync(db, id, link.CoachId) : null,
            // Round 30, B1: a free link that coaches them at once, and the program it brings.
            joinStraightAway = link.JoinStraightAway && package is null,
            program = program is { } pr ? new { name = pr.Name, weeks = pr.Weeks, hasDays = pr.HasDays, start = link.ProgramStart, startsOn = link.ProgramStartsOn } : null,
        });
    }

    private static string RelationshipState(CoachClientRelationship? r) => r switch
    {
        null or { Status: CoachClientStatus.Revoked } => "none",
        { Status: CoachClientStatus.Active } => "active",
        { Status: CoachClientStatus.Paused } => "paused",
        { RequestedByClient: true } => "requested",
        _ => "invited",
    };

    private static async Task<IResult> RequestCoaching(
        string code, [FromBody] CoachingRequestBody req, ClaimsPrincipal caller, AppDbContext db, IConfiguration config,
        CoachPaymentService payments, CancellationToken ct)
    {
        var link = await FindLink(db, code);
        if (link is null) return Results.NotFound(new { error = "That link doesn't exist." });

        var me = caller.GetUserId();
        if (link.CoachId == me) return Results.BadRequest(new { error = "This is your own link." });
        if (await db.Blocks.AnyAsync(b => (b.BlockerId == link.CoachId && b.BlockedId == me) || (b.BlockerId == me && b.BlockedId == link.CoachId)))
            return Results.NotFound(new { error = "That link doesn't exist." });

        // A sandbox sample client only ever asks its own coach, and doesn't pay: the walkthrough
        // has it use whatever link the coach made, paid or not.
        var sampleOwner = await db.Users.Where(u => u.Id == me && u.IsSample).Select(u => u.SampleOwnerId).FirstOrDefaultAsync();
        var isSample = sampleOwner is not null;
        if (isSample && sampleOwner != link.CoachId)
            return Results.NotFound(new { error = "That link doesn't exist." });

        var sharing = req.Sharing ?? SharingDto.All;
        var existing = await db.CoachClientRelationships
            .FirstOrDefaultAsync(r => r.CoachId == link.CoachId && r.ClientId == me);

        var relState = RelationshipState(existing);
        if (!isSample && relState is "none" or "requested" && link.PaidPackage is not null)
            return Results.Json(new { error = "This link is paid: pay to start coaching.", code = "payment_required" },
                statusCode: StatusCodes.Status402PaymentRequired);

        var use = (await LinkUse(db, [link.Id]))[link.Id];
        // A sample client can use a link that isn't live yet: that's how "Try it as Niamh" works.
        var state = !isSample && !CoachingAccess.CanCoach(link.Coach, config) ? "notlive" : LinkState(link, use.Joined + use.Waiting, DateTime.UtcNow);
        if (relState == "none" && state != "active")
            return Results.Json(new { error = LinkStateMessage(state), code = state }, statusCode: StatusCodes.Status410Gone);

        // "Join straight away" (round 30, B1): coached at once, no request for the coach to answer.
        // A paid link pays first (above); a coach who's full still gets a request (their waiting list).
        if (link.JoinStraightAway && link.PaidPackage is null && state == "active" && relState is "none" or "requested" or "invited"
            && (isSample || !CoachIntake.IsFull(link.Coach, await CoachIntake.TakenAsync(db, link.CoachId, DateTime.UtcNow))))
        {
            // An offer they'd pay for stays the way in: a free link doesn't skip paying for it.
            if (existing is not null && await CoachRequestEndpoints.HasOpenPaidOfferAsync(db, existing.Id, ct))
                return CoachRequestEndpoints.PaymentRequired(link.Coach);
            return await JoinAsync(db, link, me, existing, sharing, req.TimeZone, isSample, payments, ct);
        }

        // New, waiting-list, already-asked and invited-by-the-coach requests all follow the same
        // rules as asking from the profile (CoachRequestEndpoints).
        var interested = req.InterestedPackageId ?? (link.PayAndStart ? null : link.PackageId);
        return await CoachRequestEndpoints.CreateOrUpdateAsync(db, link.Coach, me, req.Answers, interested, sharing, link.Id, isSample);
    }

    /// Joining through a "join straight away" link: coaching starts now, with the link's program
    /// from its start. Like taking an offer: other coaches end (one at a time) and the coach's forms start.
    private static async Task<IResult> JoinAsync(AppDbContext db, CoachInviteLink link, Guid me, CoachClientRelationship? rel,
        SharingDto sharing, string? timeZone, bool isSample, CoachPaymentService payments, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        if (rel is null)
        {
            rel = new CoachClientRelationship { CoachId = link.CoachId, ClientId = me };
            db.CoachClientRelationships.Add(rel);
        }
        rel.Status = CoachClientStatus.Active;
        rel.RequestedByClient = true;
        rel.InviteLinkId = link.Id;
        rel.RequestStage = null;
        rel.WaitingSince = null;
        rel.ApplySharing(sharing);
        rel.UpdatedAt = now; // "client since"
        await db.CoachOffers.Where(o => o.RelationshipId == rel.Id && o.State == OfferStates.Open)
            .ExecuteUpdateAsync(o => o.SetProperty(x => x.State, OfferStates.Replaced).SetProperty(x => x.ClosedAt, now), ct);
        var client = await db.Users.FirstAsync(u => u.Id == me, ct);
        CoachIntake.Post(db, rel, me, CoachIntake.Events.Joined,
            $"{CoachIntake.NameOf(client)} joined through your link \"{link.Name}\". Coaching has started.", null, null, now);
        if (!isSample)
        {
            db.Notifications.Add(new Notification { UserId = link.CoachId, ActorId = me, Type = NotificationType.CoachJoined, CreatedAt = now });
            CoachAutoMessages.Queue(db, rel, link.Coach, client, CoachAutoMessages.When.Start, now);
        }
        await payments.SwitchCoachesAsync(me, link.CoachId, now, ct);
        await CoachForms.StartAsync(db, rel, now, ct);
        await CoachForms.StartLinkProgramAsync(db, rel, now, timeZone, ct);
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { relationshipId = rel.Id, status = "active", stage = (string?)null });
    }

    private static string LinkStateMessage(string state) => state switch
    {
        "notlive" => "This coach isn't taking clients through LogIt yet.",
        "expired" => "This link has expired.",
        "full" => "This link has reached its limit.",
        _ => "This link has been turned off.",
    };

    private static Task<CoachInviteLink?> FindLink(AppDbContext db, string code)
    {
        var normalized = Registration.Normalize(code);
        if (normalized is null) return Task.FromResult<CoachInviteLink?>(null);
        return db.CoachInviteLinks.Include(l => l.Coach).Include(l => l.Package).FirstOrDefaultAsync(l => l.Code == normalized);
    }

    // ── Coach: answer requests ───────────────────────────────────────────────

    private static async Task<IResult> GetRequests(ClaimsPrincipal caller, AppDbContext db)
    {
        var coachId = caller.GetUserId();
        var rows = await db.CoachClientRelationships.AsNoTracking()
            .Include(r => r.Client)
            .Include(r => r.InviteLink)
            .Where(r => r.CoachId == coachId && r.Status == CoachClientStatus.Pending && r.RequestedByClient)
            .OrderByDescending(r => r.UpdatedAt)
            .ToListAsync();
        var offers = await LatestOffersAsync(db, rows.Select(r => r.Id).ToList());
        var now = DateTime.UtcNow;
        return Results.Ok(new
        {
            requests = rows.Select(r => new
            {
                relationshipId = r.Id,
                client = r.Client.ToProfileDto(false),
                linkName = r.InviteLink?.Name,
                sharing = r.ToSharingDto(),
                requestedAt = r.UpdatedAt,
                // Requests (canvas C1–C6): where it stands, what they answered, any offer.
                stage = r.RequestStage ?? CoachIntake.Events.Asked,
                answers = CoachIntake.AnswersOf(r),
                interestedPackageId = r.InterestedPackageId,
                waitingSince = r.WaitingSince,
                offer = offers.TryGetValue(r.Id, out var o) ? OfferDto(o, now) : null,
            }),
        });
    }

    /// The newest offer on each request.
    private static async Task<Dictionary<Guid, CoachOffer>> LatestOffersAsync(AppDbContext db, List<Guid> relIds) =>
        (await db.CoachOffers.AsNoTracking().Where(o => relIds.Contains(o.RelationshipId)).ToListAsync())
            .GroupBy(o => o.RelationshipId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(o => o.CreatedAt).First());

    private static object OfferDto(CoachOffer o, DateTime now) => new
    {
        card = CoachIntake.CardOf(o),
        state = CoachIntake.StateOf(o, now),
        createdAt = o.CreatedAt,
        packageId = o.PackageId, // editing the offer (canvas C6) starts from its package
        holdDays = (int)Math.Max(1, Math.Round((o.HoldUntil - o.CreatedAt).TotalDays)),
    };

    private static async Task<IResult> AcceptRequest(Guid relationshipId, ClaimsPrincipal caller, AppDbContext db)
    {
        var r = await FindRequest(db, relationshipId, caller.GetUserId());
        if (r is null) return Results.NotFound();
        r.Status = CoachClientStatus.Active;
        r.RequestStage = null;
        r.UpdatedAt = DateTime.UtcNow;
        await CoachForms.StartLinkProgramAsync(db, r, r.UpdatedAt);
        await db.SaveChangesAsync();
        return Results.NoContent();
    }

    private static async Task<IResult> DeclineRequest(Guid relationshipId, ClaimsPrincipal caller, AppDbContext db)
    {
        var r = await FindRequest(db, relationshipId, caller.GetUserId());
        if (r is null) return Results.NotFound();
        r.Status = CoachClientStatus.Revoked; // see RevokeRelationship for why not deleted
        r.RequestStage = RequestStages.NotAFit;
        r.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Results.NoContent();
    }

    private static Task<CoachClientRelationship?> FindRequest(AppDbContext db, Guid id, Guid coachId) =>
        db.CoachClientRelationships.FirstOrDefaultAsync(r =>
            r.Id == id && r.CoachId == coachId && r.Status == CoachClientStatus.Pending && r.RequestedByClient);

    /// The client's own requests still waiting for a coach's answer; with includeClosed, also
    /// the ones closed (not a fit, withdrawn) and not deleted. Older apps don't ask for those.
    private static async Task<IResult> GetMyRequests(ClaimsPrincipal caller, AppDbContext db, bool includeClosed = false)
    {
        var me = caller.GetUserId();
        var rows = await db.CoachClientRelationships.AsNoTracking()
            .Include(r => r.Coach)
            .Where(r => r.ClientId == me && r.RequestedByClient && (r.Status == CoachClientStatus.Pending
                || (includeClosed && r.Status == CoachClientStatus.Revoked
                    && (r.RequestStage == RequestStages.NotAFit || r.RequestStage == RequestStages.Withdrawn))))
            .OrderByDescending(r => r.UpdatedAt)
            .ToListAsync();
        var offers = await LatestOffersAsync(db, rows.Select(r => r.Id).ToList());
        var now = DateTime.UtcNow;
        return Results.Ok(new
        {
            requests = rows.Select(r => new
            {
                relationshipId = r.Id,
                coach = r.Coach.ToProfileDto(false),
                sharing = r.ToSharingDto(),
                requestedAt = r.UpdatedAt,
                stage = r.RequestStage ?? CoachIntake.Events.Asked,
                closed = r.Status == CoachClientStatus.Revoked,
                answers = CoachIntake.AnswersOf(r),
                waitingSince = r.WaitingSince,
                expectSpots = r.RequestStage == RequestStages.Waiting ? r.Coach.CoachExpectSpots : null,
                offer = offers.TryGetValue(r.Id, out var o) ? OfferDto(o, now) : null,
            }),
        });
    }

    // ── Client: sharing switches ─────────────────────────────────────────────

    private static async Task<IResult> UpdateSharing(
        Guid relationshipId, [FromBody] SharingDto sharing, ClaimsPrincipal caller, AppDbContext db)
    {
        var me = caller.GetUserId();
        var r = await db.CoachClientRelationships.FirstOrDefaultAsync(x =>
            x.Id == relationshipId && x.ClientId == me
            && (x.Status == CoachClientStatus.Active || x.Status == CoachClientStatus.Pending));
        if (r is null) return Results.NotFound();
        // UpdatedAt is left alone: it's when coaching started ("client since").
        r.ApplySharing(sharing);
        await db.SaveChangesAsync();
        return Results.Ok(new { sharing = r.ToSharingDto() });
    }
}

/// ProgramStart: "join", "monday" or "date" (with ProgramStartsOn); see CoachInviteLink.
public record CreateLinkRequest(string? Name, int? ExpiresInDays, int? MaxUses, Guid? PackageId = null, bool PayAndStart = false,
    bool JoinStraightAway = false, string? ProgramId = null, string? ProgramStart = null, DateTime? ProgramStartsOn = null);
/// ProgramId and JoinStraightAway: null leaves them as they are (older apps), an empty ProgramId takes the program off.
public record EditLinkRequest(string? Name, DateTime? ExpiresAt, int? MaxUses, Guid? PackageId, bool PayAndStart, bool On = true,
    bool? JoinStraightAway = null, string? ProgramId = null, string? ProgramStart = null, DateTime? ProgramStartsOn = null);
/// Answers: the coach's questions (CoachIntake), keyed by question id; older apps send none.
/// TimeZone: the phone's IANA zone, so a program "from the day they join" starts on their day.
public record CoachingRequestBody(SharingDto? Sharing, Dictionary<string, string>? Answers = null, Guid? InterestedPackageId = null, string? TimeZone = null);
