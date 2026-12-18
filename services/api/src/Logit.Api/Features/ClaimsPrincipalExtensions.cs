using System.Security.Claims;

namespace Logit.Api.Features;

public static class ClaimsPrincipalExtensions
{
    public static Guid GetUserId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? principal.FindFirstValue("sub");
        return Guid.Parse(value ?? throw new InvalidOperationException("User ID claim missing."));
    }

    /// The caller's id, or null when signed out (endpoints that also serve anonymous readers).
    public static Guid? GetUserIdOrNull(this ClaimsPrincipal principal) =>
        principal.Identity?.IsAuthenticated == true ? principal.GetUserId() : null;

    /// The signed-in session this access token belongs to (RefreshToken.SessionKey), if it names one.
    public static Guid? CurrentSession(this ClaimsPrincipal principal) =>
        Guid.TryParse(principal.FindFirstValue(Auth.TokenService.SessionClaim), out var sid) ? sid : null;
}
