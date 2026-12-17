using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Logit.Api.Data.Entities;
using Logit.Api.Features.Social;
using Microsoft.EntityFrameworkCore;

namespace Logit.Api.Tests;

/// Friends' workouts (round 30, call H): who sees a friend's finished workouts, on their profile
/// and in the feed, and cheering one.
public class FriendsWorkoutsTests : IDisposable
{
    private readonly ApiFactory _api = new();
    public void Dispose() => _api.Dispose();

    private const string Pull = """
        {"id":"w1","startedAtMs":1765000000000,"endedAtMs":1765002880000,"name":null,"note":"slept badly",
         "source":{"kind":"split","parentId":"s","parentName":"PPL","dayId":"d","dayName":"Pull"},
         "blocks":[
           {"id":"b2","type":"strength","orderIndex":1,"data":{"exerciseName":"Row","sets":[{"id":"x","setType":"normal","reps":8,"weight":60,"orderIndex":0}]}},
           {"id":"b1","type":"strength","orderIndex":0,"data":{"exerciseName":"Deadlift","sets":[
             {"id":"a","setType":"warmup","reps":5,"weight":140,"orderIndex":0},
             {"id":"b","setType":"normal","reps":5,"weight":110,"orderIndex":1},
             {"id":"c","setType":"normal","reps":5,"weight":110,"orderIndex":2},
             {"id":"d","setType":"normal","reps":0,"weight":110,"orderIndex":3,"target":{"reps":5}}]}},
           {"id":"b3","type":"cardio","orderIndex":2,"data":{"activityName":"Bike","intervals":[]}}]}
        """;

    /// Pro so the browser-less test client can back up (Free backs up one phone, by device id).
    private async Task<HttpClient> Trainee(string name, string? dataJson = Pull)
    {
        var (http, _, _) = await _api.SignUpAsync(name, UserTier.Pro);
        if (dataJson is not null)
        {
            var running = """{"id":"w2","startedAtMs":1765100000000,"blocks":[]}"""; // still going: never shown
            (await http.PostAsJsonAsync("/sync/sessions", new
            {
                sessions = new object[]
                {
                    new { id = "w1", startedAtMs = 1765000000000, updatedAtMs = 1, dataJson },
                    new { id = "w2", startedAtMs = 1765100000000, updatedAtMs = 1, dataJson = running },
                },
            })).EnsureSuccessStatusCode();
        }
        return http;
    }

    private static Task Follow(HttpClient who, string whom) => who.PostAsync($"/users/{whom}/follow", null).ContinueWith(t => t.Result.EnsureSuccessStatusCode());

    private static Task Set(HttpClient who, object settings) =>
        who.PutAsJsonAsync("/users/me/social-settings", settings).ContinueWith(t => t.Result.EnsureSuccessStatusCode());

    private static async Task<HttpStatusCode> Status(HttpClient who, string whom) => (await who.GetAsync($"/users/{whom}/workouts")).StatusCode;

    private static async Task<JsonElement[]> Workouts(HttpClient who, string whom) =>
        (await who.GetFromJsonAsync<JsonElement>($"/users/{whom}/workouts", ApiFactory.Json)).GetProperty("workouts").EnumerateArray().ToArray();

    private static async Task<bool> ProfileSays(HttpClient who, string whom) =>
        (await who.GetFromJsonAsync<JsonElement>($"/users/{whom}", ApiFactory.Json)).GetProperty("canSeeWorkouts").GetBoolean();

    private static async Task<JsonElement[]> FeedWorkouts(HttpClient who) =>
        (await who.GetFromJsonAsync<JsonElement>("/posts/feed", ApiFactory.Json)).GetProperty("workouts").EnumerateArray().ToArray();

    [Fact]
    public async Task Followers_see_a_finished_workout_as_a_summary_without_the_note()
    {
        var ciara = await Trainee("ciara");
        var (liam, _, _) = await _api.SignUpAsync("liam");
        await Follow(liam, "ciara");

        Assert.True(await ProfileSays(liam, "ciara"));
        var w = Assert.Single(await Workouts(liam, "ciara")); // the running one isn't there
        Assert.Equal("Pull", w.GetProperty("name").GetString());
        Assert.Equal(2_880_000, w.GetProperty("duration").GetInt64());
        var lifts = w.GetProperty("exercises").EnumerateArray().ToArray();
        Assert.Equal(["Deadlift", "Row"], lifts.Select(l => l.GetProperty("name").GetString()));
        Assert.Equal((2, 110.0, 5), (lifts[0].GetProperty("sets").GetInt32(), lifts[0].GetProperty("weight").GetDouble(), lifts[0].GetProperty("reps").GetInt32()));
        Assert.DoesNotContain("slept", w.GetRawText());
        Assert.Equal(JsonValueKind.Null, w.GetProperty("cheers").ValueKind); // the count is the owner's

        var inFeed = Assert.Single(await FeedWorkouts(liam));
        Assert.Equal("ciara", inFeed.GetProperty("username").GetString());
        Assert.Empty(await FeedWorkouts(ciara)); // not your own
    }

    [Fact]
    public async Task Followers_only_is_the_default_so_someone_not_following_sees_nothing()
    {
        await Trainee("ciara");
        var (dev, _, _) = await _api.SignUpAsync("dev");

        Assert.Equal(HttpStatusCode.Forbidden, await Status(dev, "ciara"));
        Assert.False(await ProfileSays(dev, "ciara"));
        Assert.Equal(HttpStatusCode.Unauthorized, await Status(_api.CreateClient(), "ciara")); // signed out
    }

    [Fact]
    public async Task Everyone_on_a_public_account_reaches_anyone_signed_in_but_a_private_account_stays_with_accepted_followers()
    {
        var ciara = await Trainee("ciara");
        var (dev, _, _) = await _api.SignUpAsync("dev");
        await Set(ciara, new { showWorkouts = "Everyone" });
        Assert.Equal(HttpStatusCode.OK, await Status(dev, "ciara"));
        Assert.Empty(await FeedWorkouts(dev)); // the feed is still only people you follow

        await Set(ciara, new { isPrivate = true });
        Assert.Equal(HttpStatusCode.Forbidden, await Status(dev, "ciara"));
        await Follow(dev, "ciara"); // only a request on a private account
        Assert.Equal(HttpStatusCode.Forbidden, await Status(dev, "ciara"));
        Assert.Empty(await FeedWorkouts(dev));

        (await ciara.PostAsync("/users/me/follow-requests/dev/accept", null)).EnsureSuccessStatusCode();
        Assert.Single(await Workouts(dev, "ciara"));
        Assert.Single(await FeedWorkouts(dev));
    }

    [Fact]
    public async Task Only_me_hides_them_from_followers_profile_and_feed()
    {
        var ciara = await Trainee("ciara");
        var (liam, _, _) = await _api.SignUpAsync("liam");
        await Follow(liam, "ciara");
        await Set(ciara, new { showWorkouts = "OnlyMe" });

        Assert.Equal(HttpStatusCode.Forbidden, await Status(liam, "ciara"));
        Assert.False(await ProfileSays(liam, "ciara"));
        Assert.Empty(await FeedWorkouts(liam));
        Assert.Single(await Workouts(ciara, "ciara")); // yours are always yours

        // A refresh follows the setting each time it changes: back to Followers and the item is back.
        await Set(ciara, new { showWorkouts = "Followers" });
        Assert.Single(await FeedWorkouts(liam));
        await Set(ciara, new { showWorkouts = "OnlyMe" });
        Assert.Empty(await FeedWorkouts(liam));
        Assert.Equal("OnlyMe", (await ciara.GetFromJsonAsync<JsonElement>("/users/me/social-settings", ApiFactory.Json)).GetProperty("showWorkouts").GetString());
    }

    [Fact]
    public async Task Unfollowing_or_a_block_either_way_hides_them()
    {
        var ciara = await Trainee("ciara");
        var (liam, _, _) = await _api.SignUpAsync("liam");
        await Follow(liam, "ciara");
        var id = (await Workouts(liam, "ciara"))[0].GetProperty("id").GetGuid();

        (await liam.DeleteAsync("/users/ciara/follow")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, await Status(liam, "ciara"));
        Assert.Empty(await FeedWorkouts(liam));
        Assert.Equal(HttpStatusCode.NotFound, (await liam.PostAsync($"/workouts/{id}/cheer", null)).StatusCode);

        await Follow(liam, "ciara");
        await Set(ciara, new { showWorkouts = "Everyone" });
        (await ciara.PostAsync("/users/liam/block", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, await Status(liam, "ciara"));
        Assert.Empty(await FeedWorkouts(liam));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(ciara, "liam"));
    }

    [Fact]
    public async Task A_cheer_counts_once_tells_the_owner_and_respects_their_cheers_setting()
    {
        var ciara = await Trainee("ciara");
        var (liam, liamId, _) = await _api.SignUpAsync("liam");
        var (ava, _, _) = await _api.SignUpAsync("ava");
        await Follow(liam, "ciara");
        await Follow(ava, "ciara");
        var id = (await Workouts(liam, "ciara"))[0].GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NoContent, (await liam.PostAsync($"/workouts/{id}/cheer", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await liam.PostAsync($"/workouts/{id}/cheer", null)).StatusCode);
        Assert.True((await Workouts(liam, "ciara"))[0].GetProperty("cheered").GetBoolean());
        Assert.Equal(1, (await Workouts(ciara, "ciara"))[0].GetProperty("cheers").GetInt32());
        Assert.Equal(HttpStatusCode.NotFound, (await ciara.PostAsync($"/workouts/{id}/cheer", null)).StatusCode); // not your own
        await _api.WithDbAsync(async db => Assert.Equal(1, await db.Notifications.CountAsync(n => n.ActorId == liamId && n.Type == NotificationType.WorkoutCheer)));
        // The notification names the workout (its day from the plan), and the push line says so too.
        var note = (await ciara.GetFromJsonAsync<JsonElement>("/notifications", ApiFactory.Json)).GetProperty("notifications").EnumerateArray().Single(n => n.GetProperty("type").GetString() == "WorkoutCheer");
        Assert.Equal("Pull", note.GetProperty("workout").GetProperty("name").GetString());
        await _api.WithDbAsync(async db =>
        {
            var n = await db.Notifications.Include(x => x.Session).SingleAsync(x => x.ActorId == liamId && x.Type == NotificationType.WorkoutCheer);
            n.CreatedAt = DateTimeOffset.FromUnixTimeMilliseconds(1765002880000).UtcDateTime.AddDays(1);
            Assert.Equal("cheered your Pull workout from Saturday", Logit.Api.Features.Push.PushDispatcher.CheeredWorkout(n));
        });

        await Set(ciara, new { cheersFrom = "Off" });
        Assert.False((await Workouts(ava, "ciara"))[0].GetProperty("canCheer").GetBoolean());
        Assert.Equal(HttpStatusCode.Forbidden, (await ava.PostAsync($"/workouts/{id}/cheer", null)).StatusCode);
    }

    [Fact]
    public void A_workout_that_isnt_finished_or_readable_has_no_summary()
    {
        Assert.Null(WorkoutEndpoints.Summarise("""{"startedAtMs":1,"blocks":[]}"""));
        Assert.Null(WorkoutEndpoints.Summarise("not json"));
        Assert.Null(WorkoutEndpoints.Summarise("[]"));
        var s = WorkoutEndpoints.Summarise("""{"startedAtMs":1000,"endedAtMs":61000,"name":"Legs","blocks":[{"type":"strength","data":{"exerciseName":"Plank","sets":[{"setType":"normal","reps":0,"weight":0,"completed":true}]}}]}""");
        Assert.Equal(("Legs", 60_000L), (s!.Name, s.Duration));
        Assert.Equal(new WorkoutEndpoints.ExerciseDto("Plank", 1, null, null), Assert.Single(s.Exercises));
    }

    [Fact]
    public void A_weighted_push_counts_with_its_load_and_the_name_falls_back_to_the_phones_title()
    {
        var s = WorkoutEndpoints.Summarise("""
            {"startedAtMs":1000,"endedAtMs":61000,"autoTitle":"Push","blocks":[
            {"type":"strength","orderIndex":0,"data":{"exerciseName":"Bench Press","sets":[{"setType":"normal","reps":3,"weight":20,"completed":true}]}},
            {"type":"cardio","orderIndex":1,"data":{"activityName":"Sled Push","intervals":[{"distanceM":20,"durationMs":null,"weightKg":40},{"distanceM":20,"weightKg":50}]}},
            {"type":"cardio","orderIndex":2,"data":{"activityName":"Running","intervals":[{"distanceM":5000,"durationMs":1800000}]}}]}
            """);
        Assert.Equal("Push", s!.Name);
        Assert.Equal(["Bench Press", "Sled Push"], s.Exercises.Select(e => e.Name));
        Assert.Equal(new WorkoutEndpoints.ExerciseDto("Sled Push", 2, 50, null, 20), s.Exercises[1]);
    }
}
