import { browser } from "$app/environment";
import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
import { onActiveOwnerChange } from "$lib/data/activeOwner";
import { writable } from "svelte/store";
import {
  House,
  List,
  Rss,
  User,
  SquareChartGantt,
  ChartNoAxesColumn,
  Library,
  Settings,
  Sparkles,
  MessagesSquare,
  Apple,
  CircleCheckBig,
  Lightbulb,
  Users,
  UserCheck,
} from "lucide-svelte";
import { authStore } from "$lib/api/authStore.svelte";
import { apiClient } from "@logit/core/api/client";
import { cachedCoaches } from "$lib/features/coaching/coachCache.svelte";
export type NavItemId =
  | "home"
  | "sessions"
  | "social"
  | "messages"
  | "profile"
  | "splits"
  | "progress"
  | "exercises"
  | "nutrition"
  | "habits"
  | "settings"
  | "plugins"
  | "insights"
  | "clients"
  | "coach";

export type NavItemDef = {
  id: NavItemId;
  href: string;
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  icon: any;
  authRequired: boolean;
  /** Only for coaches (Studio, or a self-hosted server where everything is included). */
  coachOnly?: boolean;
  /** Only for someone with a coach (My coach). */
  coachedOnly?: boolean;
  guideMark?: string;
};

export const NAV_ITEM_DEFS: NavItemDef[] = [
  { id: "home",      href: "/",          label: "Home",      icon: House,             authRequired: false                          },
  { id: "social",    href: "/social",     label: "Social",    icon: Rss,               authRequired: true                         },
  { id: "messages",  href: "/messages",   label: "Messages",  icon: MessagesSquare,    authRequired: true                         },
  { id: "sessions",  href: "/sessions",   label: "Sessions",  icon: List,              authRequired: false, guideMark: "nav-sessions" },
  { id: "profile",   href: "/profile",    label: "Profile",   icon: User,              authRequired: false },
  { id: "splits",    href: "/splits",     label: "Splits",    icon: SquareChartGantt,  authRequired: false                        },
  { id: "progress",  href: "/progress",   label: "Progress",  icon: ChartNoAxesColumn, authRequired: false                        },
  { id: "exercises", href: "/exercises",  label: "Library",   icon: Library,           authRequired: false                        },
  { id: "nutrition", href: "/nutrition",  label: "Nutrition", icon: Apple,             authRequired: false                        },
  { id: "habits",    href: "/habits",     label: "Habits",    icon: CircleCheckBig,    authRequired: false                        },
  { id: "settings",  href: "/settings",   label: "Settings",  icon: Settings,          authRequired: false                        },
  { id: "plugins",   href: "/plugins",    label: "Plugins",   icon: Sparkles,          authRequired: false                        },
  { id: "insights",  href: "/insights",   label: "Insights",  icon: Lightbulb,         authRequired: false                        },
  { id: "clients",   href: "/clients",    label: "Coaching",  icon: Users,             authRequired: true, coachOnly: true        },
  { id: "coach",     href: "/my-coach",   label: "My coach",  icon: UserCheck,         authRequired: true, coachedOnly: true      },
];

/** Number of customisable slots in the bottom bar (excludes the fixed FAB and More button). */
export const BAR_SLOTS = 3;

export type NavConfig = {
  bar: NavItemId[];  // up to BAR_SLOTS items shown in the bottom bar
  more: NavItemId[]; // items shown in the More drawer
  /** Swipe sideways between the bar pages. Missing = on (configs saved before it existed). */
  swipe?: boolean;
};

const STORAGE_KEY = "logit:nav-config:v1";

const ALL_IDS = NAV_ITEM_DEFS.map((d) => d.id);

function defaultConfig(): NavConfig {
  return {
    bar: ["home", "social", "profile"],
    more: ["coach", "clients", "messages", "sessions", "splits", "progress", "exercises", "nutrition", "habits", "settings", "plugins"],
  };
}

function ensureComplete(config: NavConfig): NavConfig {
  const existing = new Set([...config.bar, ...config.more]);
  const missing = ALL_IDS.filter((id) => !existing.has(id));
  if (missing.length === 0) return config;
  // My coach goes first, where a client looks for it (canvas row 3); anything else new goes last.
  const first = missing.filter((id) => id === "coach");
  return { ...config, more: [...first, ...config.more, ...missing.filter((id) => id !== "coach")] };
}

function load(): NavConfig {
  if (!browser) return defaultConfig();
  try {
    const raw = getAccountItem(STORAGE_KEY);
    if (!raw) return defaultConfig();
    const parsed = JSON.parse(raw) as NavConfig;
    return ensureComplete({ bar: parsed.bar ?? [], more: parsed.more ?? [], swipe: parsed.swipe });
  } catch {
    return defaultConfig();
  }
}

// Track current value synchronously for getNavConfigJson()
let _current: NavConfig = defaultConfig();

function saveToStorage(config: NavConfig) {
  if (!browser) return;
  setAccountItem(STORAGE_KEY, JSON.stringify(config));
}

function createNavConfigStore() {
  const store = writable<NavConfig>(load());
  store.subscribe((c) => { _current = c; });

  function update(fn: (c: NavConfig) => NavConfig) {
    store.update((c) => {
      const next = fn(c);
      saveToStorage(next);
      scheduleProfilePush();
      return next;
    });
  }

  function reorderBar(from: number, to: number) {
    update((c) => {
      const bar = [...c.bar];
      const [item] = bar.splice(from, 1);
      bar.splice(to, 0, item!);
      return { ...c, bar };
    });
  }

  function reorderMore(from: number, to: number) {
    update((c) => {
      const more = [...c.more];
      const [item] = more.splice(from, 1);
      more.splice(to, 0, item!);
      return { ...c, more };
    });
  }

  function moveToBar(id: NavItemId) {
    update((c) => {
      if (c.bar.length >= BAR_SLOTS || c.bar.includes(id)) return c;
      return { ...c, bar: [...c.bar, id], more: c.more.filter((x) => x !== id) };
    });
  }

  function moveToMore(id: NavItemId) {
    update((c) => {
      if (!c.bar.includes(id)) return c;
      return { ...c, bar: c.bar.filter((x) => x !== id), more: [id, ...c.more] };
    });
  }

  function moveBarUp(id: NavItemId) {
    update((c) => {
      const bar = [...c.bar];
      const idx = bar.indexOf(id);
      if (idx <= 0) return c;
      [bar[idx - 1], bar[idx]] = [bar[idx], bar[idx - 1]];
      return { ...c, bar };
    });
  }

  function moveBarDown(id: NavItemId) {
    update((c) => {
      const bar = [...c.bar];
      const idx = bar.indexOf(id);
      if (idx < 0 || idx >= bar.length - 1) return c;
      [bar[idx], bar[idx + 1]] = [bar[idx + 1], bar[idx]];
      return { ...c, bar };
    });
  }

  function moveMoreUp(id: NavItemId) {
    update((c) => {
      const more = [...c.more];
      const idx = more.indexOf(id);
      if (idx <= 0) return c;
      [more[idx - 1], more[idx]] = [more[idx], more[idx - 1]];
      return { ...c, more };
    });
  }

  function moveMoreDown(id: NavItemId) {
    update((c) => {
      const more = [...c.more];
      const idx = more.indexOf(id);
      if (idx < 0 || idx >= more.length - 1) return c;
      [more[idx], more[idx + 1]] = [more[idx + 1], more[idx]];
      return { ...c, more };
    });
  }

  /** Coaching on the bar for a coach (canvas row 1): once per account, in Social's place
   * (Social goes to the top of More). After that the bar is theirs to change. */
  function promoteCoaching() {
    const FLAG = "logit:nav-coaching-tab:v1";
    if (!browser || getAccountItem(FLAG)) return;
    setAccountItem(FLAG, "1");
    update((c) => {
      if (c.bar.includes("clients")) return c;
      const at = c.bar.indexOf("social");
      if (at >= 0) {
        const bar = [...c.bar];
        bar[at] = "clients";
        return { ...c, bar, more: ["social", ...c.more.filter((x) => x !== "clients" && x !== "social")] };
      }
      return c.bar.length < BAR_SLOTS ? { ...c, bar: [...c.bar, "clients"], more: c.more.filter((x) => x !== "clients") } : c;
    });
  }

  /** Put an item in a bar slot (Nutrition, canvas X4); what was there moves to the top of More. */
  function placeInBar(id: NavItemId, slot: number) {
    update((c) => {
      if (c.bar.includes(id)) return c;
      const bar = [...c.bar];
      const out = bar[slot];
      if (out) bar[slot] = id;
      else bar.push(id);
      const more = c.more.filter((x) => x !== id && x !== out);
      return { ...c, bar: bar.slice(0, BAR_SLOTS), more: out ? [out, ...more] : more };
    });
  }

  function setSwipe(on: boolean) {
    update((c) => ({ ...c, swipe: on }));
  }

  /** Apply a config pulled from remote sync without triggering a re-push. */
  function applyRemote(config: NavConfig) {
    const complete = ensureComplete(config);
    saveToStorage(complete);
    store.set(complete);
  }

  return {
    subscribe: store.subscribe,
    reloadForAccount: () => store.set(load()),
    reorderBar,
    reorderMore,
    promoteCoaching,
    placeInBar,
    moveToBar,
    moveToMore,
    moveBarUp,
    moveBarDown,
    moveMoreUp,
    moveMoreDown,
    setSwipe,
    applyRemote,
  };
}

export const navConfig = createNavConfigStore();
// Each account on the phone has its own copy (lib/data/accountStorage.ts): reload on a switch.
onActiveOwnerChange(() => navConfig.reloadForAccount());

export function getNavConfigJson(): string {
  return JSON.stringify(_current);
}

function scheduleProfilePush() {
  if (!browser) return;
  void import("$lib/sync/syncService").then(({ pushNavConfig }) => pushNavConfig());
}

/** Whether coach-only menu items (Clients) show: Studio, or a self-hosted server. */
/** Someone coaching me (the cached list from the last refresh). */
export function hasCoach(): boolean {
  return authStore.isAuthenticated && cachedCoaches().length > 0;
}

export function canCoach(): boolean {
  return authStore.user?.tier === "Studio" || (authStore.isAuthenticated && apiClient.isSelfHosted());
}
