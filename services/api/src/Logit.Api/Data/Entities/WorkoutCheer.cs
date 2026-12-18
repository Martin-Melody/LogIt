namespace Logit.Api.Data.Entities;

/// Someone cheered a friend's finished workout (round 30, call H): once per person per workout,
/// gone with the workout or either account.
public class WorkoutCheer
{
    public Guid SessionId { get; set; }
    public SyncedWorkoutSession Session { get; set; } = null!;
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
