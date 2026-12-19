<script lang="ts">
  import * as Tabs from "$lib/components/ui/tabs/index.js";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ChevronRight, Copy, Plus, Search, X } from "lucide-svelte";
  import { slide } from "svelte/transition";
  import PageHeader from "$lib/components/navigation/PageHeader.svelte";
  import BackButton from "$lib/components/navigation/BackButton.svelte";
  import { back } from "$lib/navigation";
  import { toast } from "$lib/components/ui/sonner";
  import {
    isWeightRecipe,
    mealTemplateTotals,
    copyMealTemplate,
    leftOutLabel,
    recipePer100gCooked,
    tombstoneCustomFood,
    tombstoneMealTemplate,
    type CustomFood,
    type MealTemplate,
    type Recipe,
  } from "@logit/core/domain/nutrition";
  import { rankByQuery } from "@logit/core/nutrition/foodSearch";
  import { getNutritionRepo } from "$lib/data/repoProvider";
  import { pushCustomFood, pushMealTemplate } from "$lib/sync/syncService";
  import { bottomNavHeight } from "$lib/stores/bottomNav.store";
  import { loadMyFoods } from "$lib/features/nutrition/foodFinder";
  import { rowPortion } from "$lib/features/nutrition/portion";
  import FoodEditor from "$lib/features/nutrition/ui/FoodEditor.svelte";
  import BottomSheet from "$lib/features/nutrition/ui/BottomSheet.svelte";
  import { fmtNum } from "$lib/features/nutrition/ui/meals";

  // Everything you've made: foods, recipes and saved meals.
  type Tab = "foods" | "recipes" | "meals";
  const startTab = page.url.searchParams.get("tab");
  let tab = $state<Tab>(startTab === "foods" || startTab === "meals" ? startTab : "recipes");
  let query = $state("");
  let loading = $state(true);
  let foods = $state<CustomFood[]>([]);
  let recipes = $state<Recipe[]>([]);
  let meals = $state<MealTemplate[]>([]);

  let editor = $state<null | { existing: CustomFood | null }>(null);
  let mealSheet = $state<null | { t: MealTemplate; name: string }>(null);

  onMount(() => void load());

  async function load() {
    const my = await loadMyFoods();
    foods = my.custom.sort((a, b) => a.food.name.localeCompare(b.food.name));
    recipes = my.recipes.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    meals = my.meals;
    loading = false;
    const edit = page.url.searchParams.get("edit");
    if (edit) {
      const row = foods.find((f) => f.food.id === edit);
      if (row) {
        tab = "foods";
        editor = { existing: row };
      }
    }
  }

  function setTab(t: Tab) {
    tab = t;
    query = "";
    const url = new URL(page.url);
    url.searchParams.set("tab", t);
    url.searchParams.delete("edit");
    void goto(url, { replaceState: true, keepFocus: true, noScroll: true });
  }

  const shownFoods = $derived(query.trim() ? rankByQuery(foods, query, (f) => f.food) : foods);
  const shownRecipes = $derived(query.trim() ? rankByQuery(recipes, query, (r) => r) : recipes);
  const shownMeals = $derived(query.trim() ? rankByQuery(meals, query, (m) => m) : meals);

  function recipeLine(r: Recipe): { main: string; sub: string } {
    if (isWeightRecipe(r)) {
      const p = recipePer100gCooked(r)!;
      return { main: `${fmtNum(p.kcal)} kcal · P ${Math.round(p.proteinG * 10) / 10}`, sub: "per 100 g cooked" };
    }
    return {
      main: `${fmtNum(r.perServing.kcal)} kcal · P ${Math.round(r.perServing.proteinG)}`,
      sub: `per serving · makes ${r.servings}`,
    };
  }

  async function deleteFood(row: CustomFood) {
    editor = null;
    await getNutritionRepo().deleteCustomFood(row.food.id);
    pushCustomFood(tombstoneCustomFood(row));
    toast(`Deleted ${row.food.name}`);
    await load();
  }

  async function saveMeal() {
    if (!mealSheet) return;
    const name = mealSheet.name.trim();
    const t = mealSheet.t;
    const original = meals.find((m) => m.id === t.id);
    mealSheet = null;
    if (!name || (name === t.name && t.items.length === original?.items.length)) return;
    const next = { ...t, name, updatedAtMs: Date.now() };
    await getNutritionRepo().saveMealTemplate(next);
    pushMealTemplate(next);
    await load();
  }

  // A copy to change (mock-up "Leave an ingredient out", board 3): it opens with its name selected.
  let mealName = $state<HTMLInputElement | null>(null);
  async function copyMeal(t: MealTemplate) {
    const copy = copyMealTemplate(t);
    await getNutritionRepo().saveMealTemplate(copy);
    pushMealTemplate(copy);
    await load();
    mealSheet = { t: copy, name: copy.name };
    queueMicrotask(() => { mealName?.focus(); mealName?.select(); });
    toast(`Copied ${t.name}`, { action: { label: "Undo", onClick: () => void deleteMeal(copy, false) } });
  }

  /** Out of the saved meal; kept when it's saved. A meal keeps at least one item. */
  function dropItem(i: number) {
    if (!mealSheet || mealSheet.t.items.length < 2) return;
    mealSheet = { ...mealSheet, t: { ...mealSheet.t, items: mealSheet.t.items.filter((_, j) => j !== i) } };
  }

  async function deleteMeal(t: MealTemplate, say = true) {
    mealSheet = null;
    await getNutritionRepo().deleteMealTemplate(t.id);
    pushMealTemplate(tombstoneMealTemplate(t));
    if (say) toast(`Deleted ${t.name}`);
    await load();
  }
</script>

<PageHeader>
  <BackButton onclick={() => back("/nutrition")} />
  <h1 class="page-title flex-1">My foods</h1>
</PageHeader>

<div class="flex flex-col gap-2.5 px-3 pb-32 pt-1">
  <Tabs.Root value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
    <Tabs.List aria-label="Your food">
      <Tabs.Trigger value="foods">Foods <span class="font-normal">{foods.length}</span></Tabs.Trigger>
      <Tabs.Trigger value="recipes">Recipes <span class="font-normal">{recipes.length}</span></Tabs.Trigger>
      <Tabs.Trigger value="meals">Meals <span class="font-normal">{meals.length}</span></Tabs.Trigger>
    </Tabs.List>
  </Tabs.Root>

  <label class="flex h-11 items-center gap-2.5 rounded-xl bg-muted px-3.5 focus-within:ring-2 focus-within:ring-ring">
    <Search class="size-4 text-muted-foreground" />
    <input class="min-w-0 flex-1 bg-transparent outline-none" placeholder="Search your {tab}" bind:value={query} aria-label="Search your {tab}" />
  </label>

  {#if loading}
    <p class="px-1 py-4 text-sm text-muted-foreground">Loading…</p>
  {:else if tab === "recipes"}
    {#if recipes.length === 0}
      <p class="px-2 py-6 text-center text-sm text-muted-foreground">
        A recipe adds up its ingredients, so you can log a portion of it like any food. Weigh the pot after cooking and you can log it by the gram.
      </p>
    {/if}
    {#each shownRecipes as r (r.id)}
      {@const line = recipeLine(r)}
      <a href="/nutrition/foods/recipe/{r.id}" class="flex items-center gap-3 rounded-2xl border border-border bg-card py-3 pl-3.5 pr-2 dark:border-transparent">
        <span class="min-w-0 flex-1">
          <span class="flex items-center gap-1.5">
            <span class="truncate font-semibold">{r.name}</span>
            {#if isWeightRecipe(r)}<span class="shrink-0 rounded-md bg-muted px-1.5 text-[11px] text-muted-foreground">by weight</span>{/if}
          </span>
          <span class="mt-0.5 flex gap-2.5 text-xs tabular-nums">
            <span>{line.main}</span><span class="text-muted-foreground">{line.sub}</span>
          </span>
          {#if r.cookedOn && r.cookedWeightG}
            <span class="mt-0.5 block text-[11px] text-muted-foreground">Pot weighed {fmtNum(r.cookedWeightG)} g · {r.cookedOn}</span>
          {/if}
        </span>
        <ChevronRight class="size-[18px] shrink-0 text-muted-foreground" />
      </a>
    {/each}
  {:else if tab === "foods"}
    {#if foods.length === 0}
      <p class="px-2 py-6 text-center text-sm text-muted-foreground">Foods you add yourself, or save from a label scan, live here.</p>
    {/if}
    {#if shownFoods.length}
      <ul class="overflow-hidden rounded-2xl border border-border bg-card dark:border-transparent">
        {#each shownFoods as f (f.food.id)}
          {@const p = rowPortion(f.food)}
          <li class="border-t border-border first:border-t-0">
            <button type="button" class="flex min-h-[58px] w-full items-center gap-3 px-4 text-left" onclick={() => (editor = { existing: f })}>
              <span class="min-w-0 flex-1">
                <span class="block truncate">{f.food.name}</span>
                <span class="block truncate text-xs text-muted-foreground tabular-nums">
                  {f.food.brand ? `${f.food.brand} · ` : ""}{p.label} · {fmtNum((f.food.per100g.kcal * p.grams) / 100)} kcal · P {Math.round((f.food.per100g.proteinG * p.grams) / 100)}
                </span>
              </span>
              <ChevronRight class="size-[18px] shrink-0 text-muted-foreground" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    {#if meals.length === 0}
      <p class="px-2 py-6 text-center text-sm text-muted-foreground">
        Open a meal's menu (the ··· on the diary) and choose "Save as a meal" to log the same foods again in one tap.
      </p>
    {/if}
    {#if shownMeals.length}
      <ul class="overflow-hidden rounded-2xl border border-border bg-card dark:border-transparent">
        {#each shownMeals as t (t.id)}
          {@const tot = mealTemplateTotals(t)}
          <li class="border-t border-border first:border-t-0">
            <button type="button" class="flex min-h-[58px] w-full items-center gap-3 px-4 text-left" onclick={() => (mealSheet = { t, name: t.name })}>
              <span class="min-w-0 flex-1">
                <span class="block truncate">{t.name}</span>
                <span class="block truncate text-xs text-muted-foreground tabular-nums">{t.items.length} items · {fmtNum(tot.kcal)} kcal · P {Math.round(tot.proteinG)}</span>
              </span>
              <ChevronRight class="size-[18px] shrink-0 text-muted-foreground" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

{#if tab !== "meals"}
  {#if tab === "recipes"}
    <a
      href="/nutrition/foods/recipe/new"
      class="fixed right-4 z-30 flex h-13 items-center gap-2 rounded-full bg-primary pl-4 pr-5 font-semibold text-primary-foreground shadow-xl"
      style="bottom: {$bottomNavHeight + 16}px"
    >
      <Plus class="size-5" strokeWidth={2.4} />New recipe
    </a>
  {:else}
    <button
      type="button"
      class="fixed right-4 z-30 flex h-13 items-center gap-2 rounded-full bg-primary pl-4 pr-5 font-semibold text-primary-foreground shadow-xl"
      style="bottom: {$bottomNavHeight + 16}px"
      onclick={() => (editor = { existing: null })}
    >
      <Plus class="size-5" strokeWidth={2.4} />New food
    </button>
  {/if}
{/if}

{#if editor}
  {@const ex = editor.existing}
  <FoodEditor
    existing={ex}
    onsave={() => {
      editor = null;
      void load();
    }}
    onclose={() => (editor = null)}
    ondelete={ex ? () => void deleteFood(ex) : null}
  />
{/if}

{#if mealSheet}
  {@const ms = mealSheet}
  {@const tot = mealTemplateTotals(ms.t)}
  <BottomSheet label={ms.t.name} onclose={() => (mealSheet = null)}>
    <div class="flex flex-col gap-3 px-5 pt-1">
      <label class="flex flex-col gap-1.5">
        <span class="text-xs font-medium text-muted-foreground">Name</span>
        <input bind:this={mealName} class="h-12 rounded-xl bg-muted px-3 font-semibold outline-none focus:ring-2 focus:ring-ring" bind:value={ms.name} />
      </label>
      <p class="text-xs text-muted-foreground tabular-nums">{fmtNum(tot.kcal)} kcal · P {Math.round(tot.proteinG)} · C {Math.round(tot.carbsG)} · F {Math.round(tot.fatG)}</p>
      <ul class="overflow-hidden rounded-xl bg-muted/50">
        {#each ms.t.items as it, i (i)}
          <li class="flex items-center gap-3 border-t border-border py-1 pl-3.5 pr-1 text-sm first:border-t-0" transition:slide={{ duration: 160 }}>
            <span class="min-w-0 flex-1 truncate">{it.name} <span class="text-muted-foreground">· {[it.servingLabel ?? (it.grams > 0 ? `${Math.round(it.grams)} g` : "Quick add"), leftOutLabel(it.leftOut)].filter(Boolean).join(" · ")}</span></span>
            <span class="tabular-nums text-muted-foreground">{fmtNum(it.computed.kcal)}</span>
            <button type="button" class="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground disabled:opacity-30" aria-label="Take {it.name} out of this meal" disabled={ms.t.items.length < 2} onclick={() => dropItem(i)}>
              <X class="size-4" />
            </button>
          </li>
        {/each}
      </ul>
      <div class="flex gap-2">
        <button type="button" class="flex h-11 items-center gap-2 rounded-xl border border-border px-3.5 text-sm font-medium" onclick={() => void copyMeal(ms.t)}><Copy class="size-4" /> Make a copy</button>
        <button type="button" class="h-11 rounded-xl px-3.5 text-sm font-medium text-destructive" onclick={() => void deleteMeal(ms.t)}>Delete this meal</button>
      </div>
    </div>
    {#snippet footer()}
      <button type="button" class="h-12 w-full rounded-xl bg-primary font-semibold text-primary-foreground" onclick={() => void saveMeal()}>Save</button>
    {/snippet}
  </BottomSheet>
{/if}
