// The signed-in user's weight unit on the web, for every weight the dashboard prints (concept audit #1).
// Read once from their synced profile; screens call weightUnit() inside markup or $derived so they update
// when it arrives. kg until then.
import type { WeightUnit } from "@logit/core/domain/units";
import { getOwnProfile } from "./deps";

let unit = $state<WeightUnit>("kg");
let asked = false;

export function weightUnit(): WeightUnit {
  if (!asked) {
    asked = true;
    void getOwnProfile().then((p) => (unit = p?.weightUnit === "lbs" ? "lbs" : "kg"));
  }
  return unit;
}

/** After the profile's unit changes on this device. */
export function setWeightUnit(u: WeightUnit): void {
  asked = true;
  unit = u;
}
