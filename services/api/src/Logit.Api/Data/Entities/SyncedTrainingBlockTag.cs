namespace Logit.Api.Data.Entities;

/// A training block the lifter tagged, or their coach set for them (mock-up "How hard was that?",
/// boards 5–7): a period, the lifts it covers, and the % of the plan to lift at (JSON blob, newest
/// wins). ClientId is the app's tag id. A coach's rows say so in DataJson ("setBy"), and only that
/// coach may change them (SyncEndpoints.PushTrainingBlocks).
public class SyncedTrainingBlockTag : ISyncedClientRow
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
