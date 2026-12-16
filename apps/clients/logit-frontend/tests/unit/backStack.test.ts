import { describe, expect, it, vi } from "vitest";
import { handleBack, onBack } from "$lib/components/sheet/sheet";

describe("Android back stack", () => {
  it("closes the newest open thing, skipping ones that are no longer open (round 30: a closed dialog swallowed back)", () => {
    const sheet = vi.fn();
    const goneDialog = vi.fn();
    const offSheet = onBack(sheet);
    const offGone = onBack(goneDialog, () => false);
    expect(handleBack()).toBe(true);
    expect(goneDialog).not.toHaveBeenCalled();
    expect(sheet).toHaveBeenCalledOnce();
    offSheet();
    expect(handleBack()).toBe(false); // nothing open: back goes to the previous screen
    offGone();
  });
});
