namespace Logit.Api.Data.Entities;

/// A lifter's own training block (Mesocycle in the app: weeks wrapped around a split, each with a type, and
/// what happens at the end). JSON blob, newest wins; ClientId is the app's block id. A coach may read a
/// client's blocks when they share their workouts (canvas B19), never write them.
public class SyncedMesocycle : ISyncedClientRow
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string ClientId { get; set; } = string.Empty;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;

    public long CreatedAtMs { get; set; }
    public long UpdatedAtMs { get; set; }
    public string DataJson { get; set; } = string.Empty;
    public long? DeletedAtMs { get; set; }
    public DateTime SyncedAt { get; set; } = DateTime.UtcNow;
}
