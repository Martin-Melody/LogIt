<!-- The plan table (docs/plan-editor.md; canvas "One plan editor", boards Main, Web-Cell, Web-Fill, Prog-Adaptive):
     every exercise a row, every week a column, each cell that week's sets as you'd type them. Blue follows week 1
     or the row's rule; black ✎ was typed into that week and stays. "Show" switches to the kg an example lifter or
     a client gets (done weeks on a client's copy). Enter or a click types in a cell, Tab moves to the next week,
     Escape cancels; right-click, ⋯ or "." for the rest. -->
<script lang="ts">
  import { onMount, tick, type Snippet } from "svelte";
  import { slide } from "svelte/transition";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import Plus from "@lucide/svelte/icons/plus";
  import { toast } from "$lib/components/ui/sonner";
  import { Button } from "$lib/components/ui/button";
  import OptionSelect from "$lib/components/option-select.svelte";
  import ActionMenu from "$lib/features/commands/ActionMenu.svelte";
  import type { RowAction } from "$lib/features/commands/commands.svelte";
  import { getWebDeps } from "$lib/deps";
  import { weightUnit } from "$lib/weightUnit.svelte";
  import { formatWeight, fromDisplayWeight, weightUnitLabel } from "@logit/core/domain/units";
  import { getProgramProgress, getProgramStartMs, groupLabel, groupRounds, inWeek, numbersAt, roundsOf, restText as restWords, parseRestText, restText, ruleFor, ruleLabel, strengthSummary, type CoachProgram, type ProgramBlock, type ProgramDay, type ProgramStrength } from "@logit/core/domain/CoachProgram";
  import { addTwin, copyWeekTo, editTemplate, freeWeekday, repeatWeek, setDayWeekday, setLength, setWeekType, templateOf, twinsOf } from "@logit/core/domain/programBuilder";
  import { weekTypeOf, weekTypeLabel, weekSets, WEEK_TYPES } from "@logit/core/domain/weekTypes";
  import * as Popover from "$lib/components/ui/popover";
  import * as ToggleGroup from "$lib/components/ui/toggle-group";
  import { Input } from "$lib/components/ui/input";
  import XIcon from "@lucide/svelte/icons/x";
  import { commands } from "$lib/features/commands/commands.svelte";
  import { cellTextIn, cellWords, readCell } from "@logit/core/domain/planCell";
  import WritingPanel from "./WritingPanel.svelte";
  import { clockWords, scoreKind } from "@logit/core/domain/groupClock";
  import * as Dialog from "$lib/components/ui/dialog";
  import * as RadioGroup from "$lib/components/ui/radio-group";
  import { clearCell, otherCell, runSets, setCellSets, tableCell, typeCell, typeOtherCell, type OtherCell, type TableCell } from "@logit/core/domain/planTable";
  import { cardioWords, drillWords, readCardioCell, readDrillCell } from "@logit/core/domain/planCardio";
  import PerSetDialog from "./PerSetDialog.svelte";
  import FillWeeksDialog from "./FillWeeksDialog.svelte";
  import { cellText as planText, planExercise, type PlanCell } from "@logit/core/domain/programPlan";
  import { relatedEstimate, type KnownLift } from "@logit/core/domain/relatedLifts";
  import { bestWorkingSet } from "@logit/core/domain/sessionHistory";
  import { estimated1RM } from "@logit/core/domain/oneRepMax";
  import type { StrengthBlockData, WorkoutSession } from "@logit/core/domain/workout";

  let { program, edit, mode = "library", clientId = null, preview = [], onadd, onaddday, dayMenu, rowMenu, onweekday, onrename, onrule, readonly = false, onsuggest, canAddWeeks = true, groupMenu }: {
    program: CoachProgram;
    edit: (fn: (p: CoachProgram) => CoachProgram) => void;
    /** A coach's library program, one client's copy (their lifts, what they've done), or the lifter's own plan. */
    mode?: "library" | "copy" | "own";
    clientId?: string | null;
    /** Library: clients with a copy, to see the numbers they'd get. */
    preview?: { clientId: string; label: string }[];
    /** "Add to …" under a day: the page's add dialog for that day. */
    onadd?: (dayId: string) => void;
    onaddday?: () => void;
    dayMenu?: (d: ProgramDay, i: number) => RowAction[];
    rowMenu?: (d: ProgramDay, b: ProgramBlock, i: number) => RowAction[];
    onweekday?: (dayId: string, weekday: number | null) => void;
    onrename?: (dayId: string, name: string) => void;
    /** A row's progression picker (Fill the weeks › A plugin's rule). */
    onrule?: (blockId: string) => void;
    /** Someone else's plan you may only look at (a coach with See, or See and suggest). */
    readonly?: boolean;
    /** See and suggest: a cell's Suggest a change. */
    onsuggest?: (s: { blockId: string; week: number; name: string; text: string }) => void;
    /** A block on a split: its weeks are set by the block, not the table. */
    canAddWeeks?: boolean;
    /** A group's header menu (Edit…, add, ungroup); the header opens its first item on click. */
    groupMenu?: (d: ProgramDay, groupId: string) => RowAction[];
  } = $props();

  type MenuArgs = { props: Record<string, unknown>; more: Snippet<[string?]> };
  const DAY = 86_400_000;
  const byOrder = <T extends { orderIndex: number }>(xs: T[]) => [...xs].sort((a, b) => a.orderIndex - b.orderIndex);
  // Groups (canvas row ST, board "supersets, giant sets and circuits"): a grey header row and A1/A2 tags, like the
  // workout's own groups. A member's sets are its rounds.
  function groupTags(d: ProgramDay): Map<string, { letter: string; tag: string; first: boolean }> {
    const out = new Map<string, { letter: string; tag: string; first: boolean }>();
    const letters = new Map<string, string>();
    const count = new Map<string, number>();
    for (const b of byOrder(d.blocks)) {
      const g = b.supersetGroup;
      if (!g) continue;
      if (!letters.has(g)) letters.set(g, String.fromCharCode(65 + letters.size));
      const n = (count.get(g) ?? 0) + 1;
      count.set(g, n);
      out.set(b.id, { letter: letters.get(g)!, tag: `${letters.get(g)}${n}`, first: n === 1 });
    }
    return out;
  }
  function groupLine(d: ProgramDay, gid: string): string {
    const g = d.groups?.find((x) => x.id === gid);
    const rounds = groupRounds(d, gid);
    // A timed group says how it runs and what it's scored by (round 2, canvas row TF).
    if (g?.clock) { const sk = scoreKind(g.clock); return `${clockWords(g.clock, rounds)}${sk ? ` · score: ${sk}` : ""}`; }
    const bits = [groupLabel(d, gid), `${rounds} ${rounds === 1 ? "round" : "rounds"}`];
    if (g?.memberRestSec) bits.push(`${restWords(g.memberRestSec)} between exercises`);
    if (g?.roundRestSec) bits.push(`${restWords(g.roundRestSec)} between rounds`);
    return bits.join(" · ");
  }
  const weeks = $derived([...program.weeks].sort((a, b) => a.weekNumber - b.weekNumber));
  // A day on a second weekday (sameAs) is the same row of the table: it shows as a weekday tag on its day.
  const days = $derived(byOrder(templateOf(program).days).filter((d) => !d.sameAs));
  const dayName = (d: ProgramDay, i: number) => d.name?.trim() || `Day ${i + 1}`;
  const blockName = (b: ProgramBlock) => (b.type === "strength" ? b.exerciseName : b.type === "cardio" ? b.activityName : b.type === "mobility" ? b.drillName : b.type === "plugin" ? b.name : "Circuit");
  const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekdayOptions = [{ value: "", label: "Any day" }, ...[1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: String(d), label: WEEKDAYS[d]! }))];
  const ordinal = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;

  let folded = $state<Record<string, boolean>>({});

  // ── Show: what was typed, or the kg someone gets ──
  // svelte-ignore state_referenced_locally
  let showing = $state<string>(mode === "copy" ? "client" : "typed");
  /** Own plan: the lifter's own workouts ("client" means them). */
  const isOwn = $derived(mode === "own");
  const EXAMPLE_KEY = "logit:coach:example-lifter";
  const EXAMPLE_DEFAULT = { "Squat": 100, "Bench Press": 80, "Deadlift": 120, "Overhead Press": 50, "Barbell Row": 75, "Barbell Curl": 40 };
  let example = $state<Record<string, number>>(EXAMPLE_DEFAULT);
  onMount(() => { try { const v = JSON.parse(localStorage.getItem(EXAMPLE_KEY) ?? "null"); if (v && typeof v === "object") example = { ...EXAMPLE_DEFAULT, ...v }; } catch { /* keep the default */ } });
  function setExample(name: string, kg: number) {
    if (!(kg > 0 && kg < 1000)) return;
    example = { ...example, [name]: kg };
    localStorage.setItem(EXAMPLE_KEY, JSON.stringify(example));
  }
  let liftsOpen = $state(false);
  let sessions = $state<WorkoutSession[]>([]);
  $effect(() => {
    const who = mode === "copy" ? clientId : showing !== "typed" && showing !== "example" && showing !== "client" ? showing : null;
    sessions = [];
    if (!who && !(isOwn && showing === "client")) return;
    void getWebDeps(who ?? undefined).workoutRepo.listAllSessions().then((s) => (sessions = s.filter((x) => x.endedAtMs != null)), () => {});
  });
  const estimates = $derived.by(() => {
    const since = Date.now() - 84 * DAY;
    const m = new Map<string, number>();
    for (const s of sessions) {
      if (s.startedAtMs < since) continue;
      for (const b of s.blocks) {
        if (b.type !== "strength") continue;
        const d = b.data as StrengthBlockData;
        const best = bestWorkingSet(d.sets);
        if (!best || best.weight <= 0) continue;
        const key = d.exerciseName.trim().toLowerCase();
        m.set(key, Math.max(m.get(key) ?? 0, estimated1RM(best.weight, best.reps)));
      }
    }
    return m;
  });
  const known = $derived.by((): KnownLift[] => {
    if (showing === "example") return Object.entries(example).map(([name, kg]) => ({ name, e1rm: kg, weight: kg, reps: 1, atMs: 0 }));
    return [...estimates].map(([name, kg]) => ({ name, e1rm: kg, weight: kg, reps: 1, atMs: 0 }));
  });
  function e1rmOf(name: string): number | null {
    const key = name.trim().toLowerCase();
    const own = known.find((k) => k.name.toLowerCase() === key);
    return own ? own.e1rm : (relatedEstimate(name, known)?.e1rmKg ?? null);
  }
  const start = $derived(mode !== "library" ? getProgramStartMs(program) : null);
  const nowWeek = $derived.by(() => {
    if (mode === "library") return null;
    const p = getProgramProgress(program);
    return p.status === "running" ? p.weekNumber : null;
  });
  function done(weekNumber: number, block: ProgramStrength) {
    if (start == null) return null;
    const from = start + (weekNumber - 1) * 7 * DAY;
    // That day's workout only: Monday's lateral raises marked Friday's "done" before Friday (round 30, Pat).
    const dayId = program.weeks.flatMap((w) => w.days).find((d) => d.blocks.some((x) => x.id === block.id))?.id;
    // The same day on its other weekdays counts too (round 30).
    const dayIds = new Set([dayId, ...(dayId ? twinsOf(program, dayId).map((t) => t.id) : [])]);
    let best: { weight: number; reps: number } | null = null;
    for (const s of sessions) {
      if (s.startedAtMs < from || s.startedAtMs >= from + 7 * DAY || s.source?.parentId !== program.id) continue;
      if (dayId && s.source?.kind === "program" && s.source.dayId && !dayIds.has(s.source.dayId)) continue;
      for (const b of s.blocks) {
        if (b.type !== "strength") continue;
        const d = b.data as StrengthBlockData;
        if (d.exerciseName.trim().toLowerCase() !== block.exerciseName.trim().toLowerCase()) continue;
        const set = bestWorkingSet(d.sets);
        if (set && (!best || estimated1RM(set.weight, set.reps) > estimated1RM(best.weight, best.reps))) best = set;
      }
    }
    return best;
  }
  const kgMode = $derived(showing !== "typed");
  const plans = $derived.by(() => {
    if (!kgMode) return new Map<string, (PlanCell | null)[]>();
    const ctx = { e1rm: e1rmOf, done: mode !== "library" ? done : undefined, weightUnit: weightUnit() };
    return new Map(days.flatMap((d) => d.blocks).filter((b) => b.type === "strength").map((b) => [b.id, planExercise(program, b.id, ctx)]));
  });
  const usual = (b: ProgramBlock) => (b.type === "strength" ? b.sets.filter((s) => s.setType !== "warmup").length : 0);
  const showOptions = $derived(mode === "copy"
    ? [{ value: "typed", label: "What you typed" }, { value: "client", label: "Their numbers" }]
    : mode === "own" ? [{ value: "typed", label: "What you typed" }, { value: "client", label: "My numbers" }]
    : [{ value: "typed", label: "What you typed" }, { value: "example", label: `An example lifter: bench ${formatWeight(example["Bench Press"] ?? 0, weightUnit())}` }, ...preview.map((c) => ({ value: c.clientId, label: c.label }))]);
  const kgClass = (c: PlanCell | null) => (!c ? "font-normal text-muted-foreground" : c.source === "done" || c.source === "pinned" ? "text-foreground" : c.source === "rule" ? "text-info" : "text-xs font-normal text-muted-foreground");

  // ── Typing in a cell ──
  type At = { blockId: string; week: number };
  let editing = $state<At | null>(null);
  let draft = $state("");
  let error = $state<string | null>(null);
  let clipboard = $state<string | null>(null);
  const same = (a: At | null, b: At) => !!a && a.blockId === b.blockId && a.week === b.week;
  /** The row being typed: lifts, cardio or a drill take different cells (round 2). */
  const editingKind = $derived(editing ? (days.flatMap((d) => d.blocks).find((x) => x.id === editing!.blockId)?.type ?? "strength") : "strength");
  const reading = $derived.by(() => {
    if (!editing) return null;
    if (editingKind === "cardio") { const r = readCardioCell(draft); return r.ok ? { ok: true as const, words: r.cell.pieces.length ? cardioWords(r.cell).join(", ") : "" } : r; }
    if (editingKind === "mobility") { const r = readDrillCell(draft); return r.ok ? { ok: true as const, words: r.cell.sets ? drillWords(r.cell) : "" } : r; }
    const r = readCell(draft);
    return r.ok ? { ok: true as const, words: r.sets.length ? cellWords(r.sets, (w) => formatWeight(w, weightUnit())).join(", ") : "" } : r;
  });
  const readingText = $derived(reading?.ok ? (reading.words ? `Reads as ${reading.words}` : "Not this week") : null);
  let writingOpen = $state(false);

  // Repeat weeks (canvas row RW): round 2 folds open to its weeks, greyed as the week they repeat; later rounds
  // fold into one column. A round-2 cell asks whether the change is for that round only or every round.
  const rounds = $derived(roundsOf(program));
  const repeating = $derived(!!program.repeats && rounds !== 1 && weeks.length > 0);
  let round2Open = $state(false);
  const round2 = $derived(repeating && round2Open ? weeks.map((w) => ({ abs: weeks.length + w.weekNumber, source: w.weekNumber })) : []);
  const laterRounds = $derived(!repeating ? null : rounds == null ? (round2Open ? "Round 3 on" : "Round 2 on") : round2Open ? (rounds > 2 ? `Rounds 3–${rounds}` : null) : `Rounds 2–${rounds}`);
  const extraCols = $derived(round2.length + (laterRounds ? 1 : 0));
  /** Numbers typed for that week of round 2 only, in words; null when it repeats its week. */
  function roundOwn(b: ProgramBlock, abs: number): string[] | null {
    if (b.type !== "strength" || !b.byWeeks?.some((x) => abs >= x.weeks.from && abs <= x.weeks.to)) return null;
    const sets = numbersAt(b, abs).sets.filter((x) => x.setType !== "warmup");
    return sets.length ? cellWords(sets, (w) => formatWeight(w, weightUnit())) : ["—"];
  }
  let roundEdit = $state<{ blockId: string; abs: number; source: number; name: string; text: string; every: string; error: string | null } | null>(null);
  let roundOpen = $state(false);
  function openRound(b: ProgramBlock, abs: number, source: number) {
    const own = b.type === "strength" && b.byWeeks?.some((x) => abs >= x.weeks.from && abs <= x.weeks.to);
    const sets = b.type === "strength" ? (own ? numbersAt(b, abs).sets : (tableCell(program, b.id, source)?.sets ?? [])) : [];
    roundEdit = { blockId: b.id, abs, source, name: blockName(b), text: sets.length ? cellTextIn(sets.filter((x) => x.setType !== "warmup"), weightUnit()) : "—", every: "this", error: null };
    roundOpen = true;
  }
  function saveRound() {
    if (!roundEdit) return;
    const r = typeCell(program, roundEdit.blockId, roundEdit.every === "every" ? roundEdit.source : roundEdit.abs, roundEdit.text, weightUnit());
    if (!r.ok) { roundEdit.error = r.error; return; }
    edit(() => r.program);
    roundOpen = false;
  }

  async function open(at: At, cell: TableCell | OtherCell) {
    if (readonly) { if ("sets" in cell) suggestFor(at, cell); return; }
    editing = at;
    draft = cell.none ? "—" : "sets" in cell ? cellTextIn(cell.sets, weightUnit()) : cell.text;
    error = null;
    await tick();
    document.getElementById(`cell-${at.blockId}-${at.week}`)?.focus();
  }
  function save(at: At, text: string): boolean {
    const kind = days.flatMap((d) => d.blocks).find((x) => x.id === at.blockId)?.type;
    const r = kind === "cardio" || kind === "mobility" ? typeOtherCell(program, at.blockId, at.week, text) : typeCell(program, at.blockId, at.week, text, weightUnit());
    if (!r.ok) { error = r.error; return false; }
    edit(() => r.program);
    return true;
  }
  function commit(move = 0) {
    if (!editing) return;
    const at = editing;
    if (!save(at, draft)) return;
    editing = null;
    error = null;
    if (move) {
      const next = { blockId: at.blockId, week: at.week + move };
      const cell = tableCell(program, next.blockId, next.week) ?? otherCell(program, next.blockId, next.week);
      if (cell && next.week >= 1 && next.week <= weeks.length) void open(next, cell);
    }
  }
  function onkey(e: KeyboardEvent) {
    if (e.key === "Enter") { e.preventDefault(); commit(); }
    else if (e.key === "Escape") { e.preventDefault(); editing = null; error = null; }
    else if (e.key === "Tab") { e.preventDefault(); commit(e.shiftKey ? -1 : 1); }
  }
  function copyRight(at: At, cell: TableCell) {
    let p = program;
    for (let w = at.week + 1; w <= weeks.length; w++) {
      const r = typeCell(p, at.blockId, w, cell.none ? "—" : cellTextIn(cell.sets, weightUnit()), weightUnit());
      if (r.ok) p = r.program;
    }
    edit(() => p);
    toast.message(`Copied to weeks ${at.week + 1}–${weeks.length}`);
  }
  // Fill the weeks (board Web-Fill).
  let fillOpen = $state(false);
  let filling = $state<{ blockId: string; name: string } | null>(null);
  // Per set (board Web-Cell): one week's sets a row each.
  let perSetOpen = $state(false);
  let perSet = $state<{ at: At; title: string; sets: import("@logit/core/domain/CoachProgram").ProgramSet[] } | null>(null);
  function openPerSet(at: At, cell: TableCell, name: string) {
    perSet = { at, title: `${name} · week ${at.week}`, sets: cell.sets };
    perSetOpen = true;
  }
  function suggestFor(at: At, cell: TableCell, name = "") {
    const b = days.flatMap((d) => d.blocks).find((x) => x.id === at.blockId);
    onsuggest?.({ blockId: at.blockId, week: at.week, name: name || (b ? blockName(b) : ""), text: cell.none ? "—" : cellTextIn(cell.sets, weightUnit()) });
  }
  function cellActions(at: At, cell: TableCell, name = ""): RowAction[] {
    if (readonly) return [
      ...(onsuggest ? [{ id: "suggest", label: "Suggest a change…", run: () => suggestFor(at, cell, name) }] : []),
      { id: "copy", label: "Copy", run: () => { clipboard = cell.none ? "—" : cellTextIn(cell.sets, weightUnit()); } },
    ];
    return [
      { id: "type", label: "Type in the cell", run: () => void open(at, cell) },
      { id: "per-set", label: "Per set…", run: () => openPerSet(at, cell, name), disabled: cell.none ? "Not this week: type sets in the cell first" : undefined },
      { id: "fill", label: "Fill the weeks…", run: () => { filling = { blockId: at.blockId, name }; fillOpen = true; }, disabled: weeks.length > 1 ? undefined : "It's one week: add a week first" },
      { id: "right", label: "Copy to the right", run: () => copyRight(at, cell), disabled: at.week < weeks.length ? undefined : "It's the last week" },
      { id: "copy", label: "Copy", separatorBefore: true, run: () => { clipboard = cell.none ? "—" : cellTextIn(cell.sets, weightUnit()); } },
      { id: "paste", label: "Paste", run: () => clipboard && save(at, clipboard), disabled: clipboard ? undefined : "Nothing copied yet" },
      { id: "clear", label: at.week === 1 ? "Clear" : "Back to week 1", run: () => edit((p) => clearCell(p, at.blockId, at.week)), disabled: at.week === 1 ? "Week 1 is the plan the others follow" : cell.typed ? undefined : "Nothing typed here" },
    ];
  }
  // ── A cell's popover (round 30, board J2): Sets, Reps, kg, for just this week or from here on ──
  // A plain cell (every set the same) gets the three boxes; anything more (%, RPE, drops, sets that differ) its text.
  type Pop = { at: At; name: string; plain: boolean; sets: string; reps: string; kg: string; text: string; scope: string; error: string | null };
  let pop = $state<Pop | null>(null);
  let popOpen = $state(false);
  let popAnchor = $state<HTMLElement | null>(null);
  const lastWeek = $derived(weeks.at(-1)?.weekNumber ?? 1);
  function plainCell(cell: TableCell): boolean {
    const f = cell.sets[0];
    if (!f || cell.none) return false;
    const keys = ["setType", "reps", "repsMin", "repsMax", "weight"] as const;
    const extra = (x: (typeof cell.sets)[number]) => x.percent1RM != null || x.rpe != null || x.dropPct != null || x.offTopPct != null || x.durationSec != null || x.distanceM != null || x.cluster != null || x.perSide || x.plusBodyweight;
    return f.setType === "normal" && cell.sets.every((x) => !extra(x) && keys.every((k) => x[k] === f[k]));
  }
  function openPop(at: At, cell: TableCell, name: string, el: HTMLElement) {
    if (readonly) { suggestFor(at, cell, name); return; }
    const f = cell.sets[0];
    // The weight it runs that week (Linear's step), so "Weeks 3–8" starts from what the table shows.
    const kg0 = runSets(program, at.blockId, at.week, cell)[0]?.weight;
    const reps = f ? (f.reps != null ? String(f.reps) : f.repsMin != null ? `${f.repsMin}${f.repsMax != null && f.repsMax !== f.repsMin ? `-${f.repsMax}` : ""}` : "") : "";
    pop = { at, name, plain: plainCell(cell), sets: String(cell.sets.length || 3), reps, kg: kg0 != null ? formatWeight(kg0, weightUnit(), { withUnit: false }) : "",
      text: cell.none ? "—" : cellTextIn(cell.sets, weightUnit()), scope: "one", error: null };
    popAnchor = el;
    popOpen = true;
  }
  const popText = (p: Pop) => (p.plain ? `${p.sets.trim()}x${p.reps.trim()}${p.kg.trim() ? ` @${p.kg.trim().replace(",", ".")}` : ""}` : p.text);
  // "3x5 @60kg" typed into the Sets box fills Sets, Reps and kg (the inline cell's shorthand).
  function applyShorthand(p: Pop) {
    if (!p.plain || !/[x×@]/i.test(p.sets)) return;
    const r = readCell(p.sets);
    const f = r.ok ? r.sets[0] : null;
    if (!r.ok || !f) { p.error = r.ok ? "Not this week" : r.error; return; }
    p.sets = String(r.sets.length);
    p.reps = f.reps != null ? String(f.reps) : f.repsMin != null ? `${f.repsMin}${f.repsMax != null && f.repsMax !== f.repsMin ? `-${f.repsMax}` : ""}` : p.reps;
    if (f.weight != null) p.kg = String(f.weight); // already in the person's unit
    p.error = null;
  }
  const popReading = $derived.by(() => {
    if (!pop || pop.plain) return null;
    const r = readCell(pop.text);
    return r.ok ? (r.sets.length ? `Reads as ${cellWords(r.sets, (w) => formatWeight(w, weightUnit())).join(", ")}` : "Not this week") : r.error;
  });
  /** What "Weeks N–8" does on this row: Linear keeps its step from there, Fixed keeps the numbers. */
  function popNote(p: Pop): string {
    const b = days.flatMap((d) => d.blocks).find((x) => x.id === p.at.blockId);
    const rule = b?.type === "strength" ? ruleFor(program, b, p.at.week) : null;
    const range = `"Weeks ${p.at.week}–${lastWeek}"`;
    const typedLater = weeks.some((w) => w.weekNumber > p.at.week && tableCell(program, p.at.blockId, w.weekNumber)?.typed);
    const what = rule?.kind === "linear" ? `${range} keeps the +${formatWeight(rule.stepKg ?? 2.5, weightUnit())} a week from here on.`
      : rule?.kind === "fixed" || !rule ? `${range} uses these numbers every week from here on.`
      : `${range} uses these from here on; the progression works from them.`;
    return typedLater ? `${what} It replaces what's typed in the weeks after.` : what;
  }
  function savePop() {
    if (!pop) return;
    applyShorthand(pop);
    if (pop.error) return;
    const to = pop.scope === "on" ? lastWeek : pop.at.week;
    const r = typeCell(program, pop.at.blockId, pop.at.week, popText(pop), weightUnit(), to);
    if (!r.ok) { pop.error = r.error; return; }
    edit(() => r.program);
    popOpen = false;
  }

  // ── A week's ⋯ (round 30, board J2): repeat it, copy it, make it light ──
  let copyFrom = $state<number | null>(null);
  let copyTo = $state("");
  let copyOpen = $state(false);
  const isLight = (n: number) => weekTypeOf(weeks.find((w) => w.weekNumber === n) ?? {})?.kind === "deload";
  function weekActions(n: number): RowAction[] {
    return [
      { id: "repeat", label: "Repeat this week", run: () => { edit((p) => repeatWeek(p, n)); toast.message(`Week ${n} again as week ${n + 1}; the weeks after moved back one`); } },
      { id: "copy", label: "Copy to week…", run: () => { copyFrom = n; copyTo = String(weeks.find((w) => w.weekNumber !== n)?.weekNumber ?? ""); copyOpen = true; }, disabled: weeks.length > 1 ? undefined : "It's the only week" },
      isLight(n)
        ? { id: "light", label: "Make it a normal week", run: () => edit((p) => setWeekType(p, n, null)) }
        : { id: "light", label: "Make it a light week", run: () => edit((p) => setWeekType(p, n, WEEK_TYPES.deload)) },
    ];
  }
  const weekMenus = $derived(!readonly && canAddWeeks);
  // ⌘K reaches them too: "Week 3: Repeat this week".
  $effect(() => {
    if (!weekMenus) return;
    commands.page = weeks.flatMap((w) => weekActions(w.weekNumber).map((a) => ({ ...a, id: `week-${w.weekNumber}-${a.id}`, label: `Week ${w.weekNumber}: ${a.label}` })));
    return () => { commands.page = []; };
  });
  function copyWeek() {
    if (copyFrom == null || !copyTo) return;
    const from = copyFrom, to = Number(copyTo);
    edit((p) => copyWeekTo(p, from, to));
    copyOpen = false;
    toast.message(`Week ${from}'s numbers copied to week ${to}`);
  }

  // ── One day on several weekdays (round 30, Pat: A on Mon and Fri) ──
  const twinOptions = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ value: String(d), label: WEEKDAYS[d]! }));
  const timesWord = (n: number) => (n === 2 ? "twice" : `${n} times`);
  function addWeekday(d: ProgramDay) {
    const last = [d, ...twinsOf(program, d.id)].map((x) => x.weekday).filter((x): x is number => x != null).at(-1);
    const wd = freeWeekday(program, last ?? d.weekday);
    if (wd == null) { toast.message("Every weekday already has a day"); return; }
    edit((p) => addTwin(p, d.id, wd));
  }
  const removeTwin = (id: string) => edit((p) => editTemplate(p, (w) => ({ ...w, days: w.days.filter((x) => x.id !== id) })));

  // Progression cells (board Prog-Adaptive, Prog-Miss): the next week planned is firm; weeks after it are estimates
  // that move after every workout (≈, dashed). On a copy or your own plan the next week says how it compares with
  // what was last lifted.
  const nextWeek = $derived(nowWeek ?? 1);
  const isEstimate = (kg: PlanCell | null, week: number) => kgMode && kg?.source === "rule" && week > nextWeek;
  function reason(b: ProgramBlock, week: number, kg: PlanCell | null): { tag: string; tone: "up" | "same" | "down"; why: string } | null {
    if (!kgMode || mode === "library" || week !== nextWeek || kg?.source !== "rule" || kg.weight == null) return null;
    const last = plans.get(b.id)?.slice(0, week - 1).reverse().find((c) => c?.source === "done");
    if (!last || last.weight == null) return null;
    const d = Math.round((kg.weight - last.weight) * 100) / 100;
    const kgText = formatWeight(Math.abs(d), weightUnit());
    if (d > 0) return { tag: `+${kgText}`, tone: "up", why: "The reps were there last time" };
    if (d < 0) return { tag: `−${kgText}`, tone: "down", why: "Eased off after sets fell short" };
    return { tag: "Same weight", tone: "same", why: "Again until the reps are there" };
  }

  /** What a cell shows: the typed text a line per group, or the kg it plans for someone. */
  function shownLines(b: ProgramBlock, cell: TableCell, kg: PlanCell | null, w0 = 1): string[] {
    if (cell.none) return ["—"];
    // What that week runs: a deload's half the sets, a Linear row's weight that week (round 30, Pat).
    if (!kgMode) return cellWords(runSets(program, b.id, w0, cell), (w) => formatWeight(w, weightUnit()));
    return [kg ? `${isEstimate(kg, w0) ? "≈ " : ""}${planText(kg, usual(b))}` : "—"];
  }
  // Typed into that week (its own numbers, or pinned on the older grid): black ✎ in both views.
  const typedMark = (cell: TableCell, kg: PlanCell | null, week: number) => !cell.none && kg?.source !== "done" && ((cell.typed && week > 1) || kg?.source === "pinned");

  // ── The row's rest and note, the same every week ──
  function setRest(b: ProgramBlock, text: string) {
    const sec = parseRestText(text);
    if (sec === null) { toast.error("Type rest like 2:00 or 90"); return; }
    edit((p) => editTemplate(p, (w) => ({ ...w, days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((x) => (x.id === b.id && x.type === "strength" ? { ...x, sets: x.sets.map((s) => ({ ...s, restSec: sec })), byWeeks: x.byWeeks?.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, restSec: sec })) })) } : x)) })) })));
  }
  function setNote(b: ProgramBlock, text: string) {
    const note = text.trim();
    edit((p) => editTemplate(p, (w) => ({ ...w, days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((x) => (x.id === b.id && (x.type === "strength" || x.type === "cardio" || x.type === "mobility") ? { ...x, note: note || undefined } : x)) })) })));
  }
  const restOf = (b: ProgramBlock) => (b.type === "strength" ? restText([...b.sets, ...(b.byWeeks?.[0]?.sets ?? [])].find((s) => s.setType !== "warmup")?.restSec) : "");
</script>

{#snippet noMore(_label?: string)}{/snippet}

{#snippet dayHeader(d: ProgramDay, di: number, { props, more }: MenuArgs)}
  <div {...props} class="flex flex-wrap items-center gap-2">
    <button type="button" class="flex size-7 items-center justify-center rounded-md hover:bg-muted" aria-expanded={!folded[d.id]} aria-label="{folded[d.id] ? 'Open' : 'Fold'} {dayName(d, di)}" onclick={() => (folded = { ...folded, [d.id]: !folded[d.id] })}>
      <ChevronDown class="size-3.5 transition-transform {folded[d.id] ? '-rotate-90' : ''}" />
    </button>
    {#if onrename}
      <input class="h-8 w-40 rounded-md border border-transparent bg-transparent px-1.5 font-semibold hover:border-border focus:border-input focus:bg-background focus:outline-none" aria-label="Name of {dayName(d, di)}" value={d.name ?? ""} placeholder={dayName(d, di)} onchange={(e) => onrename(d.id, e.currentTarget.value.trim())} />
    {:else}<span class="font-semibold">{dayName(d, di)}</span>{/if}
    {#if program.schedule === "in-order"}
      <span class="text-[13px] text-muted-foreground">{ordinal(di + 1)}</span>
    {:else if onweekday}
      {@const twins = twinsOf(program, d.id)}
      <OptionSelect size="sm" class="w-28" aria-label="Weekday for {dayName(d, di)}" value={d.weekday != null ? String(d.weekday) : ""} options={weekdayOptions} onValueChange={(v) => onweekday(d.id, v === "" ? null : Number(v))} />
      <!-- Round 30 (board J2): the same day on more weekdays, one progression. -->
      {#each twins as t (t.id)}
        <span class="inline-flex items-center" transition:slide={{ axis: "x", duration: 160 }}>
          <OptionSelect size="sm" class="w-24" aria-label="Also {dayName(d, di)} on" value={String(t.weekday ?? 1)} options={twinOptions} onValueChange={(v) => edit((p) => setDayWeekday(p, t.id, Number(v)))} />
          <button type="button" class="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Not on {WEEKDAYS[t.weekday ?? 1]}" onclick={() => removeTwin(t.id)}><XIcon class="size-3.5" /></button>
        </span>
      {/each}
      {#if d.weekday != null}
        <button type="button" class="inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-input px-2 text-xs font-medium text-muted-foreground hover:text-foreground" aria-label="{dayName(d, di)} on another weekday too" onclick={() => addWeekday(d)}><Plus class="size-3" />Day</button>
      {/if}
      {#if twins.length}<span class="text-xs text-muted-foreground">same day, {timesWord(twins.length + 1)} a week</span>{/if}
    {/if}
    <span class="text-[13px] text-muted-foreground">{folded[d.id] ? byOrder(d.blocks).map(blockName).join(" · ") : `${d.blocks.length} ${d.blocks.length === 1 ? "exercise" : "exercises"}`}</span>
    <!-- Beside the count, not at the far end of a table wider than the screen (round 30, Pat). -->
    {#if dayMenu}<span>{@render more(`More for ${dayName(d, di)}`)}</span>{/if}
  </div>
{/snippet}

{#snippet rowName(b: ProgramBlock, { props, more }: MenuArgs, tag?: string)}
  <div {...props} class="flex items-start gap-1">
    <div class="min-w-0 flex-1">
      <div class="flex items-center gap-1.5 font-semibold">{#if tag}<span class="rounded-[5px] bg-muted px-1.5 py-px text-[11px] font-semibold text-foreground">{tag}</span>{/if}{blockName(b)}</div>
      {#if b.type === "strength"}
        {@const rule = b.measure === "time" && !b.rule ? "Timed" : ruleLabel(b.rule ?? program.rule ?? { kind: "fixed" }, weightUnit())}
        {#if onrule && !readonly}
          <!-- Round 30 (Pat): the progression tag opens the progression. -->
          <button type="button" class="mt-1.5 inline-block rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-input hover:text-foreground" aria-label="Progression for {blockName(b)}: {rule}" onclick={() => onrule(b.id)}>{rule}</button>
        {:else}
          <span class="mt-1.5 inline-block rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">{rule}</span>
        {/if}
      {:else}
        <div class="mt-0.5 text-xs text-muted-foreground">{b.type === "cardio" ? "Cardio" : b.type === "mobility" ? "Mobility" : b.type === "plugin" ? "Plugin block" : "Circuit"}</div>
      {/if}
    </div>
    {#if rowMenu}{@render more(`More for ${blockName(b)}`)}{/if}
  </div>
{/snippet}

<div class="flex flex-col gap-3">
  <div class="flex flex-wrap items-center gap-3 text-[13px]">
    <span class="text-muted-foreground">Show</span>
    <OptionSelect size="sm" bind:value={showing} aria-label="Show" class="w-72" options={showOptions} />
    {#if showing === "example"}<Button variant="outline" size="sm" aria-expanded={liftsOpen} onclick={() => (liftsOpen = !liftsOpen)}>Change their lifts</Button>{/if}
    {#if mode !== "library" && nowWeek}<span class="text-xs text-muted-foreground">Week {nowWeek} of {weeks.length} now</span>{/if}
  </div>
  {#if showing === "example" && liftsOpen}
    <div transition:slide={{ duration: 160 }} class="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[10px] bg-muted/60 px-4 py-3 text-[13px]">
      <span class="text-xs text-muted-foreground">Their best estimated max; other exercises are worked out from these.</span>
      {#each Object.entries(example) as [name, kg] (name)}
        <label class="flex items-center gap-1.5">{name}
          <input class="h-8 w-16 rounded-[7px] border border-input bg-background px-2 text-right tabular-nums" inputmode="decimal" value={formatWeight(kg, weightUnit(), { withUnit: false })} onchange={(e) => setExample(name, fromDisplayWeight(Number(e.currentTarget.value.replace(",", ".")), weightUnit()))} aria-label="{name}, {weightUnitLabel(weightUnit())}" /> {weightUnitLabel(weightUnit())}
        </label>
      {/each}
    </div>
  {/if}

  <div class="overflow-x-auto rounded-[10px] border border-border">
    <table class="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
      <thead>
        <tr>
          <th class="sticky left-0 z-10 w-[230px] border-b border-r border-border bg-background px-3 py-2.5 text-left text-xs font-medium text-muted-foreground">Exercise <button type="button" class="ml-1.5 inline-flex h-6 items-center rounded-md border border-border px-2 text-xs font-medium text-foreground hover:bg-muted" aria-label="How to write a cell" onclick={() => (writingOpen = true)}>?</button></th>
          {#each weeks as w (w.id)}
            {@const wt = weekTypeOf(w)}
            <th class="min-w-[116px] border-b border-border px-3 py-1.5 text-left text-xs font-medium whitespace-nowrap {w.weekNumber === nowWeek ? 'text-foreground' : 'text-muted-foreground'}">
              {#snippet weekHead()}
                Week {w.weekNumber}{#if nowWeek != null && w.weekNumber < nowWeek} · done{:else if w.weekNumber === nowWeek} · now{/if}
                {#if wt}<span class="ml-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold {wt.progression === 'pauses' ? 'bg-highlight-fill/25 text-highlight' : 'bg-muted text-foreground'}">{weekTypeLabel(wt)}</span>
                {:else if w.again}<span class="ml-1.5 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-foreground" title="Plans what week {w.weekNumber - 1} did">Repeat</span>{/if}
              {/snippet}
              {#if weekMenus}
                <!-- Round 30 (board J2): the week's own ⋯, right-click or "." on it. -->
                <ActionMenu actions={weekActions(w.weekNumber)} label="More for week {w.weekNumber}" align="start">
                  {#snippet children({ props, more })}
                    <div {...props} class="flex items-center gap-0.5">{@render weekHead()}{@render more("size-7")}</div>
                  {/snippet}
                </ActionMenu>
              {:else}
                <div class="flex h-7 items-center">{@render weekHead()}</div>
              {/if}
            </th>
          {/each}
          {#each round2 as rw (rw.abs)}
            <th class="min-w-[116px] border-b border-l border-border bg-muted/40 px-3 py-2.5 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
              {#if rw.source === 1}<button type="button" class="mr-1 rounded border border-border bg-background px-1.5 text-[11px] font-medium text-foreground" onclick={() => (round2Open = false)}>Fold</button>{/if}Week {rw.abs} <span class="font-normal">· round 2</span>
            </th>
          {/each}
          {#if laterRounds}
            <th class="w-[132px] border-b border-l border-border bg-muted/40 px-3 py-2.5 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
              {#if !round2Open}<button type="button" class="rounded-md border border-border bg-background px-2 py-0.5 text-xs font-medium text-foreground" aria-expanded="false" onclick={() => (round2Open = true)}>{laterRounds} ▸</button>{:else}{laterRounds}{/if}
            </th>
          {/if}
          <th class="w-[76px] border-b border-border px-3 py-2.5 text-left text-xs font-medium text-muted-foreground">Rest</th>
          <th class="border-b border-border px-3 py-2.5 text-left text-xs font-medium text-muted-foreground">Note</th>
          <th class="w-12 border-b border-border px-2 py-2">
            {#if !readonly && canAddWeeks}<button type="button" class="flex h-8 w-8 items-center justify-center rounded-lg border border-dashed border-input text-muted-foreground hover:text-foreground" aria-label="Add a week" onclick={() => edit((p) => setLength(p, p.weeks.length + 1))}><Plus class="size-4" /></button>{/if}
          </th>
        </tr>
      </thead>
      {#each days as d, di (d.id)}
        <tbody>
          <tr>
            <td colspan={weeks.length + extraCols + 4} class="border-b border-border bg-muted/40 px-3 py-1.5">
              {#if dayMenu}
                <ActionMenu actions={dayMenu(d, di)} label="More for {dayName(d, di)}">{#snippet children(a)}{@render dayHeader(d, di, a)}{/snippet}</ActionMenu>
              {:else}
                {@render dayHeader(d, di, { props: {}, more: noMore })}
              {/if}
            </td>
          </tr>
          {#if !folded[d.id]}
            {@const tags = groupTags(d)}
            {#each byOrder(d.blocks) as b, bi (b.id)}
              {@const tag = tags.get(b.id)}
              {#if tag?.first && b.supersetGroup}
                {@const gid = b.supersetGroup}
                <tr>
                  <td colspan={weeks.length + extraCols + 4} class="border-b border-border bg-muted px-3 py-1.5 text-xs text-muted-foreground">
                    {#if groupMenu && !readonly}
                      <ActionMenu actions={groupMenu(d, gid)} label="More for group {tag.letter}">
                        {#snippet children({ props })}
                          <button type="button" {...props} class="font-semibold text-foreground hover:underline" onclick={() => groupMenu?.(d, gid)[0]?.run?.()}>{tag.letter} · {groupLine(d, gid)}</button>
                        {/snippet}
                      </ActionMenu>
                    {:else}
                      <span class="font-semibold text-foreground">{tag.letter} · {groupLine(d, gid)}</span>
                    {/if}
                  </td>
                </tr>
              {/if}
              <tr transition:slide={{ duration: 160 }}>
                <td class="sticky left-0 z-10 border-b border-r border-border bg-background px-3 py-2.5 align-top {tag ? 'shadow-[inset_2px_0_0_var(--color-input)]' : ''}">
                  {#if rowMenu}
                    <ActionMenu actions={rowMenu(d, b, bi)} label="More for {blockName(b)}">{#snippet children(a)}{@render rowName(b, a, tag?.tag)}{/snippet}</ActionMenu>
                  {:else}
                    {@render rowName(b, { props: {}, more: noMore }, tag?.tag)}
                  {/if}
                </td>
                {#each weeks as w (w.id)}
                  {@const cell = b.type === "strength" ? tableCell(program, b.id, w.weekNumber) : null}
                  {@const oc = b.type === "cardio" || b.type === "mobility" ? otherCell(program, b.id, w.weekNumber) : null}
                  {@const at = { blockId: b.id, week: w.weekNumber }}
                  {@const kg = kgMode && b.type === "strength" ? (plans.get(b.id)?.[w.weekNumber - 1] ?? null) : null}
                  <td class="border-b border-border px-3 py-2.5 align-top">
                    {#if (cell || oc) && same(editing, at)}
                      <input id="cell-{b.id}-{w.weekNumber}" class="h-9 w-full rounded-lg border bg-background px-2.5 text-[13px] font-semibold tabular-nums outline-none {error ? 'border-destructive ring-[3px] ring-destructive/15' : 'border-info ring-[3px] ring-info/20'}"
                        aria-label="{blockName(b)}, week {w.weekNumber}" aria-invalid={!!error} aria-describedby="cell-note"
                        bind:value={draft} onkeydown={onkey} onblur={() => { if (editing && same(editing, at) && !error) commit(); }} oninput={() => (error = null)} />
                      <div id="cell-note" class="mt-1.5 text-xs leading-snug {error ? 'text-destructive' : 'text-muted-foreground'}">{error ?? (reading && !reading.ok ? reading.error : readingText ?? "")}{#if error || (reading && !reading.ok)}<button type="button" class="ml-1 font-medium text-foreground underline underline-offset-2" onmousedown={(e) => e.preventDefault()} onclick={() => (writingOpen = true)}>How to write a cell</button>{/if}</div>
                    {:else if cell}
                      {@const lines = shownLines(b, cell, kg, w.weekNumber)}
                      {@const why = reason(b, w.weekNumber, kg)}
                      <ActionMenu actions={cellActions(at, cell, blockName(b))} label="More for {blockName(b)}, week {w.weekNumber}">
                        {#snippet children({ props })}
                          <button {...props} type="button" class="-mx-2 -my-1.5 block w-[calc(100%+1rem)] rounded-lg border px-2 py-1.5 {isEstimate(kg, w.weekNumber) ? 'border-dashed border-info/45' : 'border-transparent'} text-left text-[13px] font-semibold leading-relaxed tabular-nums hover:border-border {cell.none ? 'font-normal text-muted-foreground' : typedMark(cell, kg, w.weekNumber) || (!kgMode && cell.typed) ? 'text-foreground' : kgMode ? kgClass(kg) : 'text-info'}"
                            aria-label="{blockName(b)}, week {w.weekNumber}: {lines.join(', ')}{kg?.source === 'done' ? ', done' : typedMark(cell, kg, w.weekNumber) ? ', typed' : ''}"
                            onclick={(e) => (b.type === "strength" ? openPop(at, cell, blockName(b), e.currentTarget) : void open(at, cell))} onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); void open(at, cell); } }}>
                            {#each lines as line, i (i)}<span class="block whitespace-nowrap">{line}{#if i === lines.length - 1 && typedMark(cell, kg, w.weekNumber)}<span class="ml-1 text-[11px] font-normal text-muted-foreground" aria-hidden="true">✎</span>{/if}{#if i === lines.length - 1 && kg?.source === "done"}<span class="ml-1 text-[10px] font-normal text-muted-foreground">done</span>{/if}</span>{/each}
                          </button>
                          {#if why}
                            <span class="mt-1.5 block text-xs font-normal leading-snug text-muted-foreground"><span class="mr-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold {why.tone === 'down' ? 'bg-highlight-fill/25 text-highlight' : why.tone === 'same' ? 'bg-info/12 text-info' : 'bg-muted text-foreground'}">{why.tag}</span>{why.why}</span>
                          {/if}
                        {/snippet}
                      </ActionMenu>
                    {:else if oc}
                      <!-- Cardio pieces and drills, in words (round 2, canvas row TF); typed black, following week 1 blue. -->
                      <button type="button" class="-mx-2 -my-1.5 block w-[calc(100%+1rem)] rounded-lg border border-transparent px-2 py-1.5 text-left text-[13px] font-semibold leading-relaxed hover:border-border {oc.none ? 'font-normal text-muted-foreground' : oc.typed ? 'text-foreground' : 'text-info'}"
                        aria-label="{blockName(b)}, week {w.weekNumber}: {oc.words.join(', ')}{oc.typed && w.weekNumber > 1 && !oc.none ? ', typed' : ''}" disabled={readonly}
                        onclick={() => void open(at, oc)}>
                        {#each oc.words as line, i (i)}<span class="block {i > 0 ? 'text-xs font-normal text-muted-foreground' : ''}">{line}{#if i === 0 && oc.typed && w.weekNumber > 1 && !oc.none}<span class="ml-1 text-[11px] font-normal text-muted-foreground" aria-hidden="true">✎</span>{/if}</span>{/each}
                      </button>
                    {:else if inWeek(b, w.weekNumber)}
                      <span class="text-[13px] text-muted-foreground">{b.type === "strength" ? strengthSummary(b) : w.weekNumber === (b.weeks?.from ?? 1) ? "Same each week" : ""}</span>
                    {:else}
                      <span class="text-[13px] text-muted-foreground">—</span>
                    {/if}
                  </td>
                {/each}
                {#each round2 as rw (rw.abs)}
                  {@const own = roundOwn(b, rw.abs)}
                  <td class="border-b border-l border-border bg-muted/40 px-3 py-2.5 align-top">
                    {#if b.type === "strength"}
                      <button type="button" class="block w-full text-left text-[13px] {own ? 'font-semibold text-foreground' : 'text-muted-foreground'}" disabled={readonly}
                        aria-label="{blockName(b)}, week {rw.abs}: {own ? own.join(', ') + ', this round only' : `as week ${rw.source}`}" onclick={() => openRound(b, rw.abs, rw.source)}>
                        {#if own}{#each own as line, i (i)}<span class="block">{line}</span>{/each}<span class="text-[11px] font-normal text-muted-foreground">✎ this round only</span>{:else}as week {rw.source}{/if}
                      </button>
                    {/if}
                  </td>
                {/each}
                {#if laterRounds}<td class="border-b border-l border-border bg-muted px-3 py-2.5 align-top text-[13px] text-muted-foreground">{b.type === "strength" ? "repeats" : ""}</td>{/if}
                <td class="border-b border-border px-2 py-2 align-top">
                  {#if b.type === "strength"}
                    <input class="h-9 w-[64px] rounded-lg border border-transparent bg-transparent px-1.5 text-[13px] tabular-nums hover:border-border focus:border-input focus:outline-none" aria-label="Rest for {b.exerciseName}" readonly={readonly} value={restOf(b)} placeholder="–" onchange={(e) => setRest(b, e.currentTarget.value)} />
                  {/if}
                </td>
                <td class="border-b border-border px-2 py-2 align-top">
                  {#if b.type === "strength" || b.type === "cardio" || b.type === "mobility"}
                    <input class="h-9 w-full min-w-[160px] rounded-lg border border-transparent bg-transparent px-1.5 text-[13px] text-muted-foreground hover:border-border focus:border-input focus:text-foreground focus:outline-none" aria-label="Note for {blockName(b)}" readonly={readonly} value={b.note ?? ""} placeholder="Add a note" onchange={(e) => setNote(b, e.currentTarget.value)} />
                  {/if}
                </td>
                <td class="border-b border-border"></td>
              </tr>
            {/each}
            {#if onadd}
              <tr>
                <td colspan={weeks.length + extraCols + 4} class="border-b border-border px-3 py-2">
                  <button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-input px-3 text-[13px] font-medium text-muted-foreground hover:text-foreground" onclick={() => onadd(d.id)}><Plus class="size-3.5" />Add to {dayName(d, di)}</button>
                </td>
              </tr>
            {/if}
          {/if}
        </tbody>
      {/each}
    </table>
  </div>
  {#if onaddday}
    <button type="button" class="inline-flex h-9 items-center gap-1.5 self-start rounded-lg border border-dashed border-input px-3 text-[13px] font-medium text-muted-foreground hover:text-foreground" onclick={onaddday}><Plus class="size-3.5" />Add a day</button>
  {/if}
  <div class="flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-muted-foreground">
    {#if kgMode}
      {#if mode !== "library"}<span>done: {isOwn ? "what you lifted" : "what they lifted"}</span>{/if}
      <span><span class="font-semibold text-info">Blue</span>: worked out by the progression; moves as they train</span>
      <span><span class="font-semibold text-foreground">Black ✎</span>: typed by you; stays</span>
      <span><span class="rounded-md border border-dashed border-info/45 px-1 font-semibold text-info">≈ dashed</span>: an estimate that moves after every workout</span>
    {:else}
      <span><span class="font-semibold text-info">Blue</span>: follows week 1 or the row's rule</span>
      <span><span class="font-semibold text-foreground">Black ✎</span>: typed into that week, it stays</span>
      <span>—: not this week</span>
    {/if}
    <span>Type like 3x8-12, 3x5+ @75%, 5@65%, 3x10 +1 drop</span>
    <span><kbd class="rounded border border-b-2 border-border px-1 text-[11px]">Enter</kbd> type · <kbd class="rounded border border-b-2 border-border px-1 text-[11px]">Tab</kbd> next week · right-click for more</span>
  </div>
</div>

{#if perSet}
  <PerSetDialog bind:open={perSetOpen} title={perSet.title} sets={perSet.sets} onsave={(sets) => { const at = perSet!.at; edit((p) => setCellSets(p, at.blockId, at.week, sets)); }} />
{/if}

{#if filling}
  <FillWeeksDialog bind:open={fillOpen} {program} blockId={filling.blockId} name={filling.name} onfill={(p) => edit(() => p)} onplugin={() => onrule?.(filling!.blockId)} />
{/if}

<WritingPanel bind:open={writingOpen} />

<Popover.Root bind:open={popOpen}>
  <Popover.Content customAnchor={popAnchor} side="bottom" align="start" class="w-[300px] gap-3 p-3.5" role="dialog" aria-label={pop ? `${pop.name}, week ${pop.at.week}` : undefined}>
    {#if pop}
      {@const p = pop}
      {@const wt = weekTypeOf(weeks.find((w) => w.weekNumber === p.at.week) ?? {})}
      <span class="text-[13px] font-semibold">{p.name} · week {p.at.week}</span>
      {#if p.plain}
        <div class="grid grid-cols-3 gap-1.5">
          {#each [["sets", "Sets"], ["reps", "Reps"], ["kg", weightUnitLabel(weightUnit())]] as [k, label] (k)}
            <label class="flex flex-col gap-1 text-xs text-muted-foreground">{label}
              <Input class="h-9 tabular-nums" inputmode={k === "reps" ? "text" : "decimal"} bind:value={p[k as "sets" | "reps" | "kg"]} oninput={() => (p.error = null)} onblur={() => k === "sets" && applyShorthand(p)} onkeydown={(e) => { if (e.key === "Enter") savePop(); }} />
            </label>
          {/each}
        </div>
      {:else}
        <label class="flex flex-col gap-1 text-xs text-muted-foreground">Sets
          <Input class="h-9 font-semibold tabular-nums" bind:value={p.text} oninput={() => (p.error = null)} onkeydown={(e) => { if (e.key === "Enter") savePop(); }} />
          {#if popReading}<span class="leading-snug">{popReading}</span>{/if}
        </label>
      {/if}
      {#if wt && wt.setsTimes != null && wt.setsTimes !== 1}<span class="text-xs text-muted-foreground">A {weekTypeLabel(wt).toLowerCase()} week: they do {weekSets(wt, Number(p.sets) || 1)} of these sets.</span>{/if}
      {#if p.at.week > 1 && p.at.week < lastWeek}
        <ToggleGroup.Root type="single" variant="outline" class="w-full" value={p.scope} onValueChange={(v: string) => { if (v) p.scope = v; }} aria-label="Change it for">
          <ToggleGroup.Item value="one" class="h-9 flex-1 text-[13px]">Just week {p.at.week}</ToggleGroup.Item>
          <ToggleGroup.Item value="on" class="h-9 flex-1 text-[13px]">Weeks {p.at.week}–{lastWeek}</ToggleGroup.Item>
        </ToggleGroup.Root>
        <span class="text-xs leading-snug text-muted-foreground">{popNote(p)}</span>
      {:else if p.at.week === 1 && weeks.length > 1}
        <span class="text-xs leading-snug text-muted-foreground">Later weeks follow week 1 unless you've typed into them.</span>
      {/if}
      {#if p.error}<span class="text-xs text-destructive">{p.error}</span>{/if}
      <div class="flex items-center gap-2">
        <Button size="sm" class="flex-1" onclick={savePop}>Save</Button>
        {#if p.text !== "—"}<Button size="sm" variant="outline" onclick={() => { popOpen = false; if (pop) { const cell = tableCell(program, pop.at.blockId, pop.at.week); if (cell) openPerSet(pop.at, cell, pop.name); } }}>Per set…</Button>{/if}
      </div>
    {/if}
  </Popover.Content>
</Popover.Root>

<Dialog.Root bind:open={copyOpen}>
  <Dialog.Content class="sm:max-w-sm">
    <Dialog.Header>
      <Dialog.Title>Copy week {copyFrom} to…</Dialog.Title>
      <Dialog.Description>Every exercise's numbers from week {copyFrom} go into that week, as typed. Its kind of week stays.</Dialog.Description>
    </Dialog.Header>
    <OptionSelect bind:value={copyTo} aria-label="Copy to week" options={weeks.filter((w) => w.weekNumber !== copyFrom).map((w) => ({ value: String(w.weekNumber), label: `Week ${w.weekNumber}` }))} />
    <Dialog.Footer class="gap-2">
      <Button variant="outline" onclick={() => (copyOpen = false)}>Cancel</Button>
      <Button onclick={copyWeek}>Copy</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={roundOpen}>
  <Dialog.Content class="sm:max-w-md">
    {#if roundEdit}
      <Dialog.Header>
        <Dialog.Title>{roundEdit.name}, week {roundEdit.abs}</Dialog.Title>
        <Dialog.Description>Week {roundEdit.abs} is week {roundEdit.source} of round 2.</Dialog.Description>
      </Dialog.Header>
      <label class="flex flex-col gap-1.5 text-xs text-muted-foreground">Sets
        <input class="h-10 rounded-lg border px-3 text-sm font-semibold tabular-nums text-foreground {roundEdit.error ? 'border-destructive' : 'border-input'}" bind:value={roundEdit.text} onkeydown={(e) => { if (e.key === "Enter") saveRound(); }} />
        {#if roundEdit.error}<span class="text-destructive">{roundEdit.error}</span>{/if}
      </label>
      <RadioGroup.Root bind:value={roundEdit.every} class="gap-2 text-sm" aria-label="Change it for">
        <label class="flex items-center gap-2"><RadioGroup.Item value="this" />Only round 2 (week {roundEdit.abs})</label>
        <label class="flex items-center gap-2"><RadioGroup.Item value="every" />Week {roundEdit.source} of every round</label>
      </RadioGroup.Root>
      <Dialog.Footer class="gap-2">
        <Button variant="outline" onclick={() => (roundOpen = false)}>Cancel</Button>
        <Button onclick={saveRound}>Save</Button>
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
