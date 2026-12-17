using System.Text.Json;
using System.Text.Json.Serialization;

namespace Logit.Api.Features;

/// Every time the API keeps is UTC, but SQLite hands them back without saying so and they went
/// out with no "Z": apps then read them as the viewer's local time (30.94, "since 16 Dec").
/// Postgres already marks them, so this only makes a self-hosted server answer like the hosted one.
public class UtcDateTimeConverter : JsonConverter<DateTime>
{
    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) => reader.GetDateTime();

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.Kind == DateTimeKind.Local ? value.ToUniversalTime() : DateTime.SpecifyKind(value, DateTimeKind.Utc));
}
