namespace Logit.Api.Data.Entities;

/// A coach's suggested change to one cell of a client's own plan (docs/plan-editor.md, board Pro-PhoneSuggest): the
/// week's sets as the coach would type them, with a note. The client uses it or turns it down; nothing changes
/// until they do.
public class PlanSuggestion
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ClientId { get; set; }
    public Guid CoachId { get; set; }
    /// The plan's id in the app, the exercise row's id and the week.
    public string PlanId { get; set; } = string.Empty;
    public string BlockId { get; set; } = string.Empty;
    public int Week { get; set; }
    /// The cell as typed: "2x2 @92.5%".
    public string Text { get; set; } = string.Empty;
    public string? Note { get; set; }
    /// "pending", "accepted" or "declined".
    public string Status { get; set; } = "pending";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? AnsweredAt { get; set; }
}
