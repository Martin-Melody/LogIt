using Logit.Api.Data;
using Logit.Api.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Features.Coach;

/// The day before a coach's offer stops being held, someone who hasn't answered it is reminded once (21.60):
/// otherwise a spot runs out with nobody noticing, and the coach has held it for nothing.
public static class OfferReminders
{
    public static async Task<int> SweepAsync(AppDbContext db, DateTime now, CancellationToken ct = default)
    {
        var due = await db.CoachOffers
            .Where(o => o.State == OfferStates.Open && o.HoldUntil > now && o.HoldUntil <= now.AddHours(24)
                // A hold of a day or less: the offer itself was the reminder.
                && o.CreatedAt < now.AddHours(-24)
                && o.Relationship.Status == CoachClientStatus.Pending)
            .Select(o => new { o.CreatedAt, o.Relationship.ClientId, o.Relationship.CoachId })
            .Take(2000).ToListAsync(ct);
        var sent = 0;
        foreach (var o in due)
        {
            var told = await db.Notifications.AnyAsync(n => n.UserId == o.ClientId && n.ActorId == o.CoachId
                && n.Type == NotificationType.CoachOfferEnding && n.CreatedAt >= o.CreatedAt, ct);
            if (told) continue;
            db.Notifications.Add(new Notification { UserId = o.ClientId, ActorId = o.CoachId, Type = NotificationType.CoachOfferEnding, CreatedAt = now });
            sent++;
        }
        await db.SaveChangesAsync(ct);
        return sent;
    }
}
