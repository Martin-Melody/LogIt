namespace Logit.Api.Data.Entities;

/// A lifter's own plan with weeks or per-set cells (docs/plan-editor.md): the same shape as a coach's program
/// (CoachProgram in the app), owned by the lifter. JSON blob, newest wins; ClientId is the app's plan id. A coach
/// reads a client's plans when they share their workouts; changing them is the client's choice (step 6).
public class SyncedPlan : ISyncedClientRow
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
