import { describe, expect, it } from "vitest";
import { tokenExpired } from "./client";

const jwt = (exp: number) => `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.y`;

describe("an access token past its expiry is renewed before use (21.33)", () => {
  const now = 1_800_000_000_000;
  it("expired, or within 30 s of it", () => {
    expect(tokenExpired(jwt(now / 1000 - 60), now)).toBe(true);
    expect(tokenExpired(jwt(now / 1000 + 10), now)).toBe(true);
  });
  it("still good, or not a JWT", () => {
    expect(tokenExpired(jwt(now / 1000 + 600), now)).toBe(false);
    expect(tokenExpired("opaque-token", now)).toBe(false);
  });
});
