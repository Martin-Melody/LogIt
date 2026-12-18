using Logit.Api.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Data;

public class AppDbContext(DbContextOptions options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<PairingRequest> PairingRequests => Set<PairingRequest>();
    public DbSet<Follow> Follows => Set<Follow>();
    public DbSet<Post> Posts => Set<Post>();
    public DbSet<Like> Likes => Set<Like>();
    public DbSet<Comment> Comments => Set<Comment>();
    public DbSet<CommentLike> CommentLikes => Set<CommentLike>();
    public DbSet<Block> Blocks => Set<Block>();
    public DbSet<Report> Reports => Set<Report>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<FollowRequest> FollowRequests => Set<FollowRequest>();
    public DbSet<PushDevice> PushDevices => Set<PushDevice>();
    public DbSet<FriendInvite> FriendInvites => Set<FriendInvite>();
    public DbSet<DmThread> DmThreads => Set<DmThread>();
    public DbSet<Group> Groups => Set<Group>();
    public DbSet<GroupMember> GroupMembers => Set<GroupMember>();
    public DbSet<GroupJoinRequest> GroupJoinRequests => Set<GroupJoinRequest>();
    public DbSet<GroupBan> GroupBans => Set<GroupBan>();
    public DbSet<RetiredPlugin> RetiredPlugins => Set<RetiredPlugin>();
    public DbSet<GroupInvite> GroupInvites => Set<GroupInvite>();
    public DbSet<GroupEvent> GroupEvents => Set<GroupEvent>();
    public DbSet<EventRsvp> EventRsvps => Set<EventRsvp>();
    public DbSet<BoardWeek> BoardWeeks => Set<BoardWeek>();
    public DbSet<GroupPost> GroupPosts => Set<GroupPost>();
    public DbSet<GroupComment> GroupComments => Set<GroupComment>();
    public DbSet<GroupVote> GroupVotes => Set<GroupVote>();
    public DbSet<Hashtag> Hashtags => Set<Hashtag>();
    public DbSet<DmMember> DmMembers => Set<DmMember>();
    public DbSet<DirectMessage> DirectMessages => Set<DirectMessage>();
    public DbSet<DmReaction> DmReactions => Set<DmReaction>();
    public DbSet<Story> Stories => Set<Story>();
    public DbSet<StoryView> StoryViews => Set<StoryView>();
    public DbSet<WorkoutCheer> WorkoutCheers => Set<WorkoutCheer>();
    public DbSet<CloseFriend> CloseFriends => Set<CloseFriend>();
    public DbSet<StoryHide> StoryHides => Set<StoryHide>();
    public DbSet<Photo> Photos => Set<Photo>();
    public DbSet<VoiceNote> VoiceNotes => Set<VoiceNote>();
    public DbSet<PushSettings> PushSettings => Set<PushSettings>();
    public DbSet<DiscoverDismissal> DiscoverDismissals => Set<DiscoverDismissal>();
    public DbSet<DiscoverImpression> DiscoverImpressions => Set<DiscoverImpression>();
    public DbSet<CoachClientRelationship> CoachClientRelationships => Set<CoachClientRelationship>();
    public DbSet<SyncedWorkoutSession> SyncedWorkoutSessions => Set<SyncedWorkoutSession>();
    public DbSet<SyncedSplit> SyncedSplits => Set<SyncedSplit>();
    public DbSet<SyncedExercise> SyncedExercises => Set<SyncedExercise>();
    public DbSet<CoachProgram> CoachPrograms => Set<CoachProgram>();
    public DbSet<CoachNutritionPlan> CoachNutritionPlans => Set<CoachNutritionPlan>();
    public DbSet<CheckinSchedule> CheckinSchedules => Set<CheckinSchedule>();
    public DbSet<SyncedCheckinSubmission> SyncedCheckinSubmissions => Set<SyncedCheckinSubmission>();
    public DbSet<CoachMessage> CoachMessages => Set<CoachMessage>();
    public DbSet<SyncedNutritionDay> SyncedNutritionDays => Set<SyncedNutritionDay>();
    public DbSet<SyncedCustomFood> SyncedCustomFoods => Set<SyncedCustomFood>();
    public DbSet<SyncedRecipe> SyncedRecipes => Set<SyncedRecipe>();
    public DbSet<SyncedFavoriteFood> SyncedFavoriteFoods => Set<SyncedFavoriteFood>();
    public DbSet<SyncedMealTemplate> SyncedMealTemplates => Set<SyncedMealTemplate>();
    public DbSet<SyncedExerciseSetting> SyncedExerciseSettings => Set<SyncedExerciseSetting>();
    public DbSet<SyncedTrainingBlockTag> SyncedTrainingBlockTags => Set<SyncedTrainingBlockTag>();
    public DbSet<SyncedMesocycle> SyncedMesocycles => Set<SyncedMesocycle>();
    public DbSet<SyncedPlan> SyncedPlans => Set<SyncedPlan>();
    public DbSet<PlanSuggestion> PlanSuggestions => Set<PlanSuggestion>();
    public DbSet<SyncedProgressionRecipe> SyncedProgressionRecipes => Set<SyncedProgressionRecipe>();
    public DbSet<SyncedWeightEntry> SyncedWeightEntries => Set<SyncedWeightEntry>();
    public DbSet<SyncedHabit> SyncedHabits => Set<SyncedHabit>();
    public DbSet<SyncedPlace> SyncedPlaces => Set<SyncedPlace>();
    public DbSet<SyncedHabitEntry> SyncedHabitEntries => Set<SyncedHabitEntry>();
    public DbSet<CoachHabit> CoachHabits => Set<CoachHabit>();
    public DbSet<DiagnosticReport> DiagnosticReports => Set<DiagnosticReport>();
    public DbSet<Invite> Invites => Set<Invite>();
    public DbSet<AdminAction> AdminActions => Set<AdminAction>();
    public DbSet<ServerSetting> ServerSettings => Set<ServerSetting>();
    public DbSet<ServerErrorCount> ServerErrorCounts => Set<ServerErrorCount>();
    public DbSet<BillingSubscription> BillingSubscriptions => Set<BillingSubscription>();
    public DbSet<CoachInviteLink> CoachInviteLinks => Set<CoachInviteLink>();
    public DbSet<CoachOffer> CoachOffers => Set<CoachOffer>();
    public DbSet<CheckinReview> CheckinReviews => Set<CheckinReview>();
    public DbSet<HostedPlugin> HostedPlugins => Set<HostedPlugin>();
    public DbSet<PluginRelease> PluginReleases => Set<PluginRelease>();
    public DbSet<SyncedPluginInstall> SyncedPluginInstalls => Set<SyncedPluginInstall>();
    public DbSet<SyncedInsightChart> SyncedInsightCharts => Set<SyncedInsightChart>();
    public DbSet<CoachPaymentAccount> CoachPaymentAccounts => Set<CoachPaymentAccount>();
    public DbSet<CoachPackage> CoachPackages => Set<CoachPackage>();
    public DbSet<CoachClientPayment> CoachClientPayments => Set<CoachClientPayment>();
    public DbSet<CoachPaymentReceipt> CoachPaymentReceipts => Set<CoachPaymentReceipt>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<User>(e =>
        {
            e.HasIndex(u => u.Username).IsUnique();
            e.HasIndex(u => u.Email).IsUnique();
            e.HasIndex(u => u.SampleOwnerId);
            e.HasOne(u => u.SampleOwner)
             .WithMany()
             .HasForeignKey(u => u.SampleOwnerId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<RefreshToken>(e =>
        {
            e.HasIndex(t => t.Token).IsUnique();
            e.HasIndex(t => new { t.UserId, t.SessionId });
            e.Property(t => t.Label).HasMaxLength(RefreshTokenLimits.MaxLabelChars);
            e.HasOne(t => t.User)
             .WithMany(u => u.RefreshTokens)
             .HasForeignKey(t => t.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<PairingRequest>(e =>
        {
            e.HasIndex(p => p.CodeHash).IsUnique();
            e.HasIndex(p => p.ExpiresAt);
            e.Property(p => p.CodeHash).HasMaxLength(64);
            e.Property(p => p.PollSecretHash).HasMaxLength(64);
            e.Property(p => p.Device).HasMaxLength(RefreshTokenLimits.MaxLabelChars);
        });

        model.Entity<PasswordResetToken>(e =>
        {
            e.HasIndex(t => t.Token).IsUnique();
            e.HasOne(t => t.User)
             .WithMany(u => u.PasswordResetTokens)
             .HasForeignKey(t => t.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<Follow>(e =>
        {
            e.HasKey(f => new { f.FollowerId, f.FollowedId });
            e.HasOne(f => f.Follower)
             .WithMany(u => u.Following)
             .HasForeignKey(f => f.FollowerId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(f => f.Followed)
             .WithMany(u => u.Followers)
             .HasForeignKey(f => f.FollowedId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<Post>(e =>
        {
            e.HasIndex(p => p.AuthorId);
            e.HasIndex(p => p.CreatedAt);
            e.HasOne(p => p.Author)
             .WithMany(u => u.Posts)
             .HasForeignKey(p => p.AuthorId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.RepostOf)
             .WithMany()
             .HasForeignKey(p => p.RepostOfId)
             .OnDelete(DeleteBehavior.SetNull);
        });

        model.Entity<Like>(e =>
        {
            e.HasKey(l => new { l.UserId, l.PostId });
            e.HasOne(l => l.User)
             .WithMany(u => u.Likes)
             .HasForeignKey(l => l.UserId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(l => l.Post)
             .WithMany(p => p.Likes)
             .HasForeignKey(l => l.PostId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<Comment>(e =>
        {
            e.HasIndex(c => c.PostId);
            e.HasIndex(c => c.CreatedAt);
            e.HasIndex(c => c.ParentCommentId);
            // Replies go with their comment: soft deletes do it by hand (DeleteComment), and a hard
            // delete (account deletion cascading the author's comments) cascades here.
            e.HasOne(c => c.ParentComment)
             .WithMany(c => c.Replies)
             .HasForeignKey(c => c.ParentCommentId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(c => c.Post)
             .WithMany(p => p.Comments)
             .HasForeignKey(c => c.PostId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(c => c.Author)
             .WithMany(u => u.Comments)
             .HasForeignKey(c => c.AuthorId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CommentLike>(e =>
        {
            e.HasKey(l => new { l.UserId, l.CommentId });
            e.HasOne(l => l.User)
             .WithMany(u => u.CommentLikes)
             .HasForeignKey(l => l.UserId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(l => l.Comment)
             .WithMany(c => c.Likes)
             .HasForeignKey(l => l.CommentId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<Block>(e =>
        {
            e.HasKey(b => new { b.BlockerId, b.BlockedId });
            e.HasIndex(b => b.BlockedId);
            e.HasOne(b => b.Blocker)
             .WithMany()
             .HasForeignKey(b => b.BlockerId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(b => b.Blocked)
             .WithMany()
             .HasForeignKey(b => b.BlockedId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<Invite>(e =>
        {
            e.HasIndex(i => i.Code).IsUnique();
            e.Property(i => i.Code).HasMaxLength(16);
            e.Property(i => i.Note).HasMaxLength(InviteLimits.MaxNoteChars);
            e.HasMany(i => i.Users)
             .WithOne(u => u.Invite)
             .HasForeignKey(u => u.InviteId)
             .OnDelete(DeleteBehavior.SetNull);
        });

        model.Entity<BillingSubscription>(e =>
        {
            e.HasIndex(s => new { s.Source, s.ExternalId }).IsUnique();
            e.HasIndex(s => s.UserId);
            e.HasIndex(s => new { s.State, s.ExpiresAt });
            e.Property(s => s.ExternalId).HasMaxLength(512);
            e.Property(s => s.ReplacesExternalId).HasMaxLength(512);
            e.Property(s => s.ProductId).HasMaxLength(200);
            e.HasOne(s => s.User)
             .WithMany(u => u.Subscriptions)
             .HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<DiagnosticReport>(e =>
        {
            e.HasIndex(r => r.CreatedAt);
            e.Property(r => r.AppVersion).HasMaxLength(100);
            e.Property(r => r.Platform).HasMaxLength(20);
            e.Property(r => r.Note).HasMaxLength(DiagnosticsLimits.MaxNoteChars);
            e.Property(r => r.Kind).HasMaxLength(10).HasDefaultValue("report");
            e.Property(r => r.DeviceId).HasMaxLength(64);
            e.HasOne(r => r.User)
             .WithMany()
             .HasForeignKey(r => r.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<ServerSetting>(e =>
        {
            e.HasKey(x => x.Key);
            e.Property(x => x.Key).HasMaxLength(100);
            e.Property(x => x.Value).HasMaxLength(2000);
        });

        model.Entity<ServerErrorCount>(e =>
        {
            e.HasKey(x => new { x.Date, x.Route });
            e.Property(x => x.Route).HasMaxLength(200);
        });

        // No foreign keys on purpose: the log outlives the accounts it mentions.
        model.Entity<AdminAction>(e =>
        {
            e.HasIndex(a => a.CreatedAt);
            e.HasIndex(a => a.TargetUserId);
            e.Property(a => a.Action).HasMaxLength(50);
            e.Property(a => a.ActorName).HasMaxLength(100);
            e.Property(a => a.TargetName).HasMaxLength(100);
            e.Property(a => a.Detail).HasMaxLength(500);
        });

        model.Entity<Report>(e =>
        {
            e.HasIndex(r => r.Status);
            e.HasIndex(r => new { r.TargetType, r.TargetId });
            e.HasOne(r => r.Reporter)
             .WithMany()
             .HasForeignKey(r => r.ReporterId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<FollowRequest>(e =>
        {
            e.HasKey(f => new { f.RequesterId, f.TargetId });
            e.HasIndex(f => new { f.TargetId, f.CreatedAt });
            e.HasOne(f => f.Requester)
             .WithMany()
             .HasForeignKey(f => f.RequesterId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(f => f.Target)
             .WithMany()
             .HasForeignKey(f => f.TargetId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<DiscoverDismissal>(e =>
        {
            e.HasKey(d => new { d.UserId, d.HiddenUserId });
            e.HasOne<User>()
             .WithMany()
             .HasForeignKey(d => d.UserId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(d => d.HiddenUser)
             .WithMany()
             .HasForeignKey(d => d.HiddenUserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<DiscoverImpression>(e =>
        {
            e.HasKey(i => new { i.UserId, i.Kind, i.TargetId });
            e.HasIndex(i => new { i.Arm, i.Recipe });
            e.Property(i => i.Arm).HasMaxLength(64);
            e.Property(i => i.Recipe).HasMaxLength(64);
            e.HasOne<User>()
             .WithMany()
             .HasForeignKey(i => i.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<Notification>(e =>
        {
            e.HasIndex(n => new { n.UserId, n.CreatedAt });
            e.HasIndex(n => new { n.UserId, n.ReadAt });
            e.HasIndex(n => n.PushedAt);
            e.HasOne(n => n.User)
             .WithMany()
             .HasForeignKey(n => n.UserId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(n => n.Actor)
             .WithMany()
             .HasForeignKey(n => n.ActorId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(n => n.Group).WithMany().HasForeignKey(n => n.GroupId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(n => n.Event).WithMany().HasForeignKey(n => n.EventId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(n => n.Session).WithMany().HasForeignKey(n => n.SessionId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<DmThread>(e =>
        {
            e.Property(t => t.PairKey).HasMaxLength(80);
            e.HasIndex(t => t.PairKey).IsUnique();
            e.HasOne(t => t.Group).WithMany().HasForeignKey(t => t.GroupId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<Group>(e =>
        {
            e.Property(g => g.Name).HasMaxLength(60);
            e.Property(g => g.Kind).HasMaxLength(16);
            e.Property(g => g.Place).HasMaxLength(60);
            e.Property(g => g.InviteCode).HasMaxLength(24);
            e.HasIndex(g => g.InviteCode).IsUnique();
            e.Property(g => g.Note).HasMaxLength(500);
            e.HasIndex(g => g.Access);
            e.Property(g => g.Slug).HasMaxLength(80);
            e.HasIndex(g => g.Slug);
        });
        model.Entity<GroupEvent>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(80);
            e.Property(x => x.Kind).HasMaxLength(16);
            e.Property(x => x.Place).HasMaxLength(120);
            e.Property(x => x.Details).HasMaxLength(1000);
            e.Property(x => x.Sport).HasMaxLength(24);
            e.Property(x => x.Repeats).HasMaxLength(60);
            e.HasIndex(x => new { x.GroupId, x.StartsAt });
            e.HasIndex(x => x.SeriesId);
            e.HasIndex(x => x.StartsAt);
            e.HasOne(x => x.Group).WithMany().HasForeignKey(x => x.GroupId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<GroupPost>(e =>
        {
            e.Property(p => p.Title).HasMaxLength(200);
            e.Property(p => p.Body).HasMaxLength(10000);
            e.Property(p => p.Tags).HasMaxLength(420);
            e.Property(p => p.Slug).HasMaxLength(120);
            e.Property(p => p.CardType).HasMaxLength(32);
            e.Property(p => p.CardJson).HasMaxLength(4000);
            e.HasIndex(p => new { p.GroupId, p.LastActivityAt });
            e.HasIndex(p => new { p.GroupId, p.CreatedAt });
            e.HasIndex(p => p.LastActivityAt);
            e.HasIndex(p => new { p.AuthorId, p.CreatedAt });
            e.HasOne(p => p.Group).WithMany().HasForeignKey(p => p.GroupId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.Author).WithMany().HasForeignKey(p => p.AuthorId).OnDelete(DeleteBehavior.SetNull);
        });
        model.Entity<GroupComment>(e =>
        {
            e.Property(c => c.Body).HasMaxLength(5000);
            e.HasIndex(c => c.PostId);
            e.HasOne(c => c.Post).WithMany().HasForeignKey(c => c.PostId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(c => c.Author).WithMany().HasForeignKey(c => c.AuthorId).OnDelete(DeleteBehavior.SetNull);
        });
        model.Entity<GroupVote>(e =>
        {
            e.HasIndex(v => new { v.UserId, v.PostId, v.CommentId }).IsUnique();
            e.HasIndex(v => v.PostId);
            e.HasOne<GroupPost>().WithMany().HasForeignKey(v => v.PostId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<User>().WithMany().HasForeignKey(v => v.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<Hashtag>(e =>
        {
            e.Property(h => h.Tag).HasMaxLength(40);
            e.HasIndex(h => new { h.Tag, h.CreatedAt });
            e.HasIndex(h => h.ForumPostId);
            e.HasIndex(h => h.PostId);
            e.HasOne<GroupPost>().WithMany().HasForeignKey(h => h.ForumPostId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Post>().WithMany().HasForeignKey(h => h.PostId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<BoardWeek>(e =>
        {
            e.HasKey(b => new { b.UserId, b.WeekStart });
            e.Property(b => b.WeekStart).HasMaxLength(10);
            e.HasIndex(b => b.WeekStart);
            e.HasOne(b => b.User).WithMany().HasForeignKey(b => b.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<EventRsvp>(e =>
        {
            e.HasKey(r => new { r.EventId, r.UserId });
            e.HasIndex(r => r.UserId);
            e.HasOne(r => r.Event).WithMany().HasForeignKey(r => r.EventId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<GroupJoinRequest>(e =>
        {
            e.HasKey(r => new { r.GroupId, r.UserId });
            e.HasOne(r => r.Group).WithMany().HasForeignKey(r => r.GroupId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<GroupBan>(e =>
        {
            e.HasKey(b => new { b.GroupId, b.UserId });
            e.HasOne<Group>().WithMany().HasForeignKey(b => b.GroupId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<User>().WithMany().HasForeignKey(b => b.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<GroupInvite>(e =>
        {
            e.HasKey(i => new { i.GroupId, i.InviteeId });
            e.HasIndex(i => i.InviteeId);
            e.HasOne(i => i.Group).WithMany().HasForeignKey(i => i.GroupId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<User>().WithMany().HasForeignKey(i => i.InviteeId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(i => i.Inviter).WithMany().HasForeignKey(i => i.InviterId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<GroupMember>(e =>
        {
            e.HasKey(m => new { m.GroupId, m.UserId });
            e.HasIndex(m => m.UserId);
            e.HasOne(m => m.Group).WithMany(g => g.Members).HasForeignKey(m => m.GroupId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(m => m.User).WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<DmMember>(e =>
        {
            e.HasKey(m => new { m.ThreadId, m.UserId });
            e.HasIndex(m => m.UserId);
            e.HasOne(m => m.Thread).WithMany(t => t.Members).HasForeignKey(m => m.ThreadId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(m => m.User).WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<DirectMessage>(e =>
        {
            e.Property(m => m.ClientId).HasMaxLength(64);
            e.Property(m => m.Body).HasMaxLength(2000);
            e.Property(m => m.CardType).HasMaxLength(32);
            e.Property(m => m.CardJson).HasMaxLength(4400);
            e.Property(m => m.VoicePeaks).HasMaxLength(64);
            e.HasIndex(m => new { m.ThreadId, m.CreatedAt });
            e.HasIndex(m => new { m.SenderId, m.ClientId }).IsUnique();
            e.HasIndex(m => m.PushedAt);
            e.HasOne(m => m.Thread).WithMany().HasForeignKey(m => m.ThreadId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(m => m.Sender).WithMany().HasForeignKey(m => m.SenderId).OnDelete(DeleteBehavior.SetNull);
        });
        model.Entity<DmReaction>(e =>
        {
            e.HasKey(r => new { r.MessageId, r.UserId });
            e.Property(r => r.Emoji).HasMaxLength(16);
            e.HasIndex(r => r.UserId);
            e.HasIndex(r => r.PushedAt);
            e.HasOne(r => r.Message).WithMany().HasForeignKey(r => r.MessageId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(r => r.User).WithMany().HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<Story>(e =>
        {
            e.Property(x => x.CardType).HasMaxLength(32);
            e.Property(x => x.CardJson).HasMaxLength(3800);
            e.HasIndex(x => new { x.AuthorId, x.ExpiresAt });
            e.HasIndex(x => x.ExpiresAt);
            e.HasOne(x => x.Author).WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<StoryView>(e =>
        {
            e.HasKey(v => new { v.StoryId, v.ViewerId });
            e.HasIndex(v => v.ViewerId);
            e.HasOne(v => v.Story).WithMany().HasForeignKey(v => v.StoryId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(v => v.Viewer).WithMany().HasForeignKey(v => v.ViewerId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<WorkoutCheer>(e =>
        {
            e.HasKey(c => new { c.SessionId, c.UserId });
            e.HasIndex(c => c.UserId);
            e.HasOne(c => c.Session).WithMany().HasForeignKey(c => c.SessionId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(c => c.User).WithMany().HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<CloseFriend>(e =>
        {
            e.HasKey(c => new { c.OwnerId, c.FriendId });
            e.HasIndex(c => c.FriendId);
            e.HasOne<User>().WithMany().HasForeignKey(c => c.OwnerId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(c => c.Friend).WithMany().HasForeignKey(c => c.FriendId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<StoryHide>(e =>
        {
            e.HasKey(h => new { h.OwnerId, h.HiddenId });
            e.HasIndex(h => h.HiddenId);
            e.HasOne<User>().WithMany().HasForeignKey(h => h.OwnerId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(h => h.Hidden).WithMany().HasForeignKey(h => h.HiddenId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<FriendInvite>(e =>
        {
            e.HasKey(i => i.Code);
            e.Property(i => i.Code).HasMaxLength(16);
            e.HasIndex(i => i.InviterId);
            e.HasOne(i => i.Inviter).WithMany().HasForeignKey(i => i.InviterId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<VoiceNote>(e =>
        {
            e.Property(v => v.ContentType).HasMaxLength(32);
            e.HasIndex(v => v.OwnerId);
            e.HasOne(v => v.Owner).WithMany().HasForeignKey(v => v.OwnerId).OnDelete(DeleteBehavior.SetNull);
        });
        model.Entity<Photo>(e =>
        {
            e.Property(p => p.ContentType).HasMaxLength(32);
            e.HasIndex(p => p.OwnerId);
            e.HasOne(p => p.Owner).WithMany().HasForeignKey(p => p.OwnerId).OnDelete(DeleteBehavior.SetNull);
        });

        model.Entity<PushDevice>(e =>
        {
            e.HasIndex(d => d.Token).IsUnique();
            e.Property(d => d.Token).HasMaxLength(512);
            e.Property(d => d.Platform).HasMaxLength(16);
            e.HasOne(d => d.User).WithMany().HasForeignKey(d => d.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<PushSettings>(e =>
        {
            e.HasKey(s => s.UserId);
            e.Property(s => s.TimeZone).HasMaxLength(64);
            e.HasOne(s => s.User).WithOne().HasForeignKey<PushSettings>(s => s.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CoachClientRelationship>(e =>
        {
            // Existing relationships get the default too: the coach sees the client's own plans and suggests.
            e.Property(r => r.PlansAccess).HasMaxLength(20).HasDefaultValue("suggest");
            e.HasIndex(r => new { r.CoachId, r.ClientId }).IsUnique();
            e.HasOne(r => r.Coach)
             .WithMany(u => u.CoachRelationships)
             .HasForeignKey(r => r.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(r => r.Client)
             .WithMany(u => u.ClientRelationships)
             .HasForeignKey(r => r.ClientId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(r => r.InviteLink)
             .WithMany()
             .HasForeignKey(r => r.InviteLinkId)
             .OnDelete(DeleteBehavior.SetNull);
        });

        model.Entity<CoachOffer>(e =>
        {
            e.HasIndex(o => o.RelationshipId);
            e.Property(o => o.State).HasMaxLength(16);
            e.Property(o => o.PackageName).HasMaxLength(120);
            // Goes with the request (and so with either person's account).
            e.HasOne(o => o.Relationship).WithMany().HasForeignKey(o => o.RelationshipId).OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CoachInviteLink>(e =>
        {
            e.HasIndex(l => l.Code).IsUnique();
            e.HasIndex(l => l.CoachId);
            e.Property(l => l.Code).HasMaxLength(16);
            e.Property(l => l.Name).HasMaxLength(CoachInviteLinkLimits.MaxNameChars);
            e.Property(l => l.ProgramId).HasMaxLength(64);
            e.Property(l => l.ProgramStart).HasMaxLength(8);
            e.HasOne(l => l.Coach)
             .WithMany()
             .HasForeignKey(l => l.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(l => l.Package)
             .WithMany()
             .HasForeignKey(l => l.PackageId)
             .OnDelete(DeleteBehavior.SetNull);
        });

        model.Entity<CoachPaymentAccount>(e =>
        {
            e.HasKey(a => a.CoachId);
            e.HasIndex(a => a.StripeAccountId).IsUnique();
            e.Property(a => a.StripeAccountId).HasMaxLength(100);
            e.Property(a => a.DisplayName).HasMaxLength(200);
            e.Property(a => a.Currency).HasMaxLength(3);
            e.Property(a => a.Country).HasMaxLength(2);
            e.Property(a => a.FailRule).HasMaxLength(10);
            e.HasOne(a => a.Coach)
             .WithOne()
             .HasForeignKey<CoachPaymentAccount>(a => a.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CoachPackage>(e =>
        {
            e.HasIndex(p => p.CoachId);
            e.Property(p => p.Name).HasMaxLength(PaymentLimits.MaxNameChars);
            e.Property(p => p.Description).HasMaxLength(PaymentLimits.MaxDescriptionChars);
            e.Property(p => p.Currency).HasMaxLength(3);
            e.Property(p => p.Interval).HasMaxLength(10);
            e.HasOne(p => p.Coach)
             .WithMany()
             .HasForeignKey(p => p.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CoachClientPayment>(e =>
        {
            e.HasIndex(p => p.RelationshipId).IsUnique();
            e.HasIndex(p => p.StripeSubscriptionId);
            e.HasIndex(p => p.UnpaidSince);
            e.Property(p => p.Mode).HasMaxLength(10);
            e.Property(p => p.PackageName).HasMaxLength(PaymentLimits.MaxNameChars);
            e.Property(p => p.Currency).HasMaxLength(3);
            e.Property(p => p.Interval).HasMaxLength(10);
            e.Property(p => p.State).HasMaxLength(10);
            e.Property(p => p.FailRule).HasMaxLength(10);
            e.Property(p => p.StripeCheckoutSessionId).HasMaxLength(200);
            e.Property(p => p.StripeSubscriptionId).HasMaxLength(100);
            e.Property(p => p.StripeCustomerId).HasMaxLength(100);
            e.HasOne(p => p.Relationship)
             .WithOne(r => r.Payment)
             .HasForeignKey<CoachClientPayment>(p => p.RelationshipId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CoachPaymentReceipt>(e =>
        {
            e.HasIndex(r => r.ExternalId).IsUnique();
            e.HasIndex(r => new { r.CoachId, r.PaidAt });
            e.Property(r => r.ExternalId).HasMaxLength(200);
            e.Property(r => r.Currency).HasMaxLength(3);
            e.HasOne<User>()
             .WithMany()
             .HasForeignKey(r => r.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CheckinReview>(e =>
        {
            e.HasIndex(r => new { r.CoachId, r.ClientUserId, r.SubmissionId }).IsUnique();
            e.HasIndex(r => r.ClientUserId);
            e.HasOne(r => r.Coach)
             .WithMany()
             .HasForeignKey(r => r.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(r => r.Client)
             .WithMany()
             .HasForeignKey(r => r.ClientUserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<CoachProgram>(e =>
        {
            e.HasIndex(p => new { p.CoachId, p.ProgramId }).IsUnique();
            e.HasIndex(p => new { p.RecipientUserId, p.SyncedAt });
            e.HasOne(p => p.Coach)
             .WithMany()
             .HasForeignKey(p => p.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.Recipient)
             .WithMany()
             .HasForeignKey(p => p.RecipientUserId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.Relationship)
             .WithMany()
             .HasForeignKey(p => p.RelationshipId)
             .OnDelete(DeleteBehavior.SetNull);
        });

        model.Entity<CoachNutritionPlan>(e =>
        {
            e.HasIndex(p => new { p.CoachId, p.PlanId }).IsUnique();
            e.HasIndex(p => new { p.RecipientUserId, p.SyncedAt });
            e.HasOne(p => p.Coach)
             .WithMany()
             .HasForeignKey(p => p.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.Recipient)
             .WithMany()
             .HasForeignKey(p => p.RecipientUserId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(p => p.Relationship)
             .WithMany()
             .HasForeignKey(p => p.RelationshipId)
             .OnDelete(DeleteBehavior.SetNull);
        });

        model.Entity<CheckinSchedule>(e =>
        {
            e.HasIndex(s => new { s.CoachId, s.ScheduleId }).IsUnique();
            e.HasIndex(s => new { s.RecipientUserId, s.SyncedAt });
            e.HasOne(s => s.Coach)
             .WithMany()
             .HasForeignKey(s => s.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(s => s.Recipient)
             .WithMany()
             .HasForeignKey(s => s.RecipientUserId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(s => s.Relationship)
             .WithMany()
             .HasForeignKey(s => s.RelationshipId)
             .OnDelete(DeleteBehavior.SetNull);
        });

        // One row per (user, client id). Without this a push repeating an id inserted
        // duplicates, and every later push of that id then failed (SyncEndpoints).
        model.Entity<SyncedWorkoutSession>(e => e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique());
        model.Entity<SyncedSplit>(e => e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique());

        model.Entity<SyncedCheckinSubmission>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User)
             .WithMany()
             .HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        // A user's library items. Kind is read from DataJson on push; no database default
        // on SharedWithClients (a default of true would override an explicit false).
        model.Entity<SyncedExercise>(e =>
        {
            e.Property(s => s.Kind).HasMaxLength(16);
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
        });

        // Client-owned nutrition rows — all the same shape (see Data/Entities/Nutrition.cs).
        model.Entity<SyncedNutritionDay>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedCustomFood>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedRecipe>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedFavoriteFood>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedProgressionRecipe>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedExerciseSetting>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedTrainingBlockTag>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedMesocycle>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<PlanSuggestion>(e =>
        {
            e.HasIndex(s => new { s.ClientId, s.Status });
            e.Property(s => s.PlanId).HasMaxLength(100);
            e.Property(s => s.BlockId).HasMaxLength(100);
            e.Property(s => s.Text).HasMaxLength(300);
            e.Property(s => s.Note).HasMaxLength(1000);
            e.Property(s => s.Status).HasMaxLength(20);
        });

        model.Entity<SyncedPlan>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedMealTemplate>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedWeightEntry>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        // Personal habits + their check-offs — same shape (see Data/Entities/Habits.cs).
        model.Entity<SyncedHabit>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        // Places you train (My gym) — same shape (see Data/Entities/Places.cs).
        model.Entity<SyncedPlace>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<SyncedHabitEntry>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        // Coach-assigned habits — coach→client, same shape as CheckinSchedule.
        model.Entity<CoachHabit>(e =>
        {
            e.HasIndex(h => new { h.CoachId, h.HabitId }).IsUnique();
            e.HasIndex(h => new { h.RecipientUserId, h.SyncedAt });
            e.HasOne(h => h.Coach)
             .WithMany()
             .HasForeignKey(h => h.CoachId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(h => h.Recipient)
             .WithMany()
             .HasForeignKey(h => h.RecipientUserId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(h => h.Relationship)
             .WithMany()
             .HasForeignKey(h => h.RelationshipId)
             .OnDelete(DeleteBehavior.SetNull);
        });

        model.Entity<CoachMessage>(e =>
        {
            e.Property(m => m.VoicePeaks).HasMaxLength(64);
            e.HasIndex(m => new { m.SenderUserId, m.MessageId }).IsUnique();
            e.HasIndex(m => new { m.RelationshipId, m.SyncedAt });
            e.HasOne(m => m.Relationship)
             .WithMany()
             .HasForeignKey(m => m.RelationshipId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(m => m.Sender)
             .WithMany()
             .HasForeignKey(m => m.SenderUserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        // Plugins built on the dashboard (see Data/Entities/Plugins.cs).
        model.Entity<HostedPlugin>(e =>
        {
            e.HasIndex(p => p.PluginId).IsUnique();
            e.HasIndex(p => p.DraftToken).IsUnique();
            e.HasIndex(p => p.LinkToken).IsUnique();
            e.HasIndex(p => p.OwnerId);
            e.HasOne(p => p.Owner).WithMany().HasForeignKey(p => p.OwnerId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        model.Entity<RetiredPlugin>(e =>
        {
            e.HasKey(r => r.PluginId);
            e.Property(r => r.PluginId).HasMaxLength(100);
            e.Property(r => r.Version).HasMaxLength(32);
        });

        model.Entity<PluginRelease>(e =>
        {
            e.HasIndex(r => new { r.HostedPluginId, r.Version }).IsUnique();
            e.HasIndex(r => r.Status);
            e.HasOne(r => r.Plugin).WithMany(p => p.Releases).HasForeignKey(r => r.HostedPluginId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        // Installed plugins, same shape as habits.
        model.Entity<SyncedPluginInstall>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        // Saved Insights charts, same shape as habits plus the coach who sent one.
        model.Entity<SyncedInsightChart>(e =>
        {
            e.HasIndex(s => new { s.UserId, s.SyncedAt });
            e.HasIndex(s => new { s.UserId, s.ClientId }).IsUnique();
            e.HasIndex(s => s.SentByUserId);
            e.HasOne(s => s.User).WithMany().HasForeignKey(s => s.UserId)
             .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
