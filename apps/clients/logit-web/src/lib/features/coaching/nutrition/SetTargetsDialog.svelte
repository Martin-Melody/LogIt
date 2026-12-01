<!-- Set targets (mock-up D4, approved 2026-12-01): calories and macros for a client, no meal plan needed.
     Niamh could only set targets by making an empty meal plan (agent round 22). Saved as a targets-only plan,
     so the phone needs nothing new; an existing plan keeps its meals and gets the new numbers. -->
<script lang="ts">
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import { Input } from "$lib/components/ui/input";
  import { Label } from "$lib/components/ui/label";
  import { toast } from "$lib/components/ui/sonner";
  import { getWebCoachNutritionPlanRepo } from "$lib/deps";
  import { createCoachNutritionPlan, withPlanFallback, touchCoachNutritionPlan, type CoachNutritionPlan } from "@logit/core/domain/CoachNutritionPlan";
  import { copyPlanForClient, replacePlan } from "@logit/core/domain/givingMealPlan";
  import { localDateIso } from "@logit/core/domain/nutrition";

  let { open = $bindable(false), username, first, current, onsaved }: {
    open?: boolean;
    username: string;
    first: string;
    /** Their plan now, if any: its numbers are the starting values, and its meals are kept. */
    current: CoachNutritionPlan | null;
    onsaved?: () => void;
  } = $props();

  let kcal = $state("");
  let protein = $state("");
  let carbs = $state("");
  let fat = $state("");
  let busy = $state(false);
  $effect(() => {
    if (!open) return;
    kcal = current?.kcalTarget ? String(current.kcalTarget) : "";
    protein = current?.proteinG ? String(current.proteinG) : "";
    carbs = current?.carbsG ? String(current.carbsG) : "";
    fat = current?.fatG ? String(current.fatG) : "";
  });
  const n = (s: string) => { const v = Math.round(Number(s.replace(",", "."))); return v > 0 ? v : undefined; };
  const ready = $derived(!!n(kcal));

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    busy = true;
    const numbers = { kcalTarget: n(kcal)!, proteinG: n(protein), carbsG: n(carbs), fatG: n(fat) };
    try {
      const repo = getWebCoachNutritionPlanRepo();
      if (current) {
        // Same plan, new numbers: meals and day types stay as they are.
        await repo.savePlan(touchCoachNutritionPlan({ ...current, ...numbers, kcalMode: "fixed" }), username);
      } else {
        const today = localDateIso();
        const plan = { ...createCoachNutritionPlan("Targets"), ...numbers };
        const { plan: copy } = replacePlan(null, withPlanFallback(copyPlanForClient(plan, today)), "today", today);
        await repo.savePlan(copy, username);
      }
      toast.success(`Targets sent to ${first}`);
      open = false;
      onsaved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the targets");
    } finally {
      busy = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-[480px]">
    <Dialog.Header>
      <Dialog.Title>{first}'s targets</Dialog.Title>
      <Dialog.Description>Their phone uses these instead of their own, with your name on them.{current ? "" : " No meal plan needed."}</Dialog.Description>
    </Dialog.Header>
    <form onsubmit={save} class="flex flex-col gap-4">
      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-1.5"><Label for="t-kcal">Calories</Label><div class="relative"><Input id="t-kcal" inputmode="numeric" bind:value={kcal} class="pr-11 tabular-nums" /><span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">kcal</span></div></div>
        <div class="flex flex-col gap-1.5"><Label for="t-protein">Protein</Label><div class="relative"><Input id="t-protein" inputmode="numeric" bind:value={protein} class="pr-7 tabular-nums" /><span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">g</span></div></div>
        <div class="flex flex-col gap-1.5"><Label for="t-carbs">Carbs <span class="font-normal text-muted-foreground">optional</span></Label><div class="relative"><Input id="t-carbs" inputmode="numeric" bind:value={carbs} class="pr-7 tabular-nums" /><span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">g</span></div></div>
        <div class="flex flex-col gap-1.5"><Label for="t-fat">Fat <span class="font-normal text-muted-foreground">optional</span></Label><div class="relative"><Input id="t-fat" inputmode="numeric" bind:value={fat} class="pr-7 tabular-nums" /><span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">g</span></div></div>
      </div>
      <Dialog.Footer>
        <Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button>
        <Button type="submit" disabled={!ready || busy}>{busy ? "Sending…" : `Send to ${first}`}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
