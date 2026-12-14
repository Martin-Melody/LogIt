import { log } from "@logit/core/platform/log";
import { browser } from "$app/environment";
import { Capacitor } from "@capacitor/core";
import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection,
} from "@capacitor-community/sqlite";
import { nowMs } from "@logit/core/domain/time";
import { CORE_EXERCISES, LIBRARY_BANK_VERSION } from "@logit/core/domain/coreExercises";

const DB_NAME = "logit";
const DB_VERSION = 1;

/** Bundled read-only food database (see scripts/build-food-db). Dropped into
 * android/ios assets/databases/ by the release build; absent in plain dev builds, where
 * the food repo falls back to the Open Food Facts API. */
const FOOD_DB_NAME = "food";

/** Bump when a shipped food.db change must reach devices that already unpacked an older
 * copy (copyFromAssets skips DBs already in the app store). Must match `meta.build_version`
 * written by scripts/build-food-db (config.dbVersion). v2 = curated common-foods column,
 * v3 = vocab table for typo correction. */
const FOOD_DB_VERSION = 4;

let sqlite: SQLiteConnection | null = null;
let db: SQLiteDBConnection | null = null;
let foodDb: SQLiteDBConnection | null = null;

function isNative() {
  return Capacitor.isNativePlatform();
}

export async function initSqlite(): Promise<void> {
  if (!browser) return;
  if (!isNative()) return;

  if (!sqlite) sqlite = new SQLiteConnection(CapacitorSQLite);

  try {
    const consistent = await sqlite.checkConnectionsConsistency();
    if (!consistent.result) await sqlite.closeAllConnections();
  } catch {
    // Plugin not fully registered yet on this boot — close all and continue
    try { await sqlite.closeAllConnections(); } catch {}
  }

  const has = await sqlite.isConnection(DB_NAME, false);
  db = has.result
    ? await sqlite.retrieveConnection(DB_NAME, false)
    : await sqlite.createConnection(
        DB_NAME,
        false,
        "no-encryption",
        DB_VERSION,
        false,
      );

  await db.open();
  await createSchemaAndSeed(db);
}

export function getDb(): SQLiteDBConnection {
  if (!db) throw new Error("SQLite not initialized. Call initSqlite() first.");
  return db;
}

/** Best-effort: copy the bundled food.db out of app assets (once) and open it read-only.
 * Silently no-ops when there's no bundled DB — getFoodDb() then returns null and the food
 * repo uses the online fallback. Safe to call more than once. */
export async function initFoodDb(): Promise<void> {
  if (!browser || !isNative() || foodDb) return;
  if (!sqlite) sqlite = new SQLiteConnection(CapacitorSQLite);

  const open = async (): Promise<SQLiteDBConnection> => {
    const has = await sqlite!.isConnection(FOOD_DB_NAME, true);
    const conn = has.result
      ? await sqlite!.retrieveConnection(FOOD_DB_NAME, true)
      : await sqlite!.createConnection(FOOD_DB_NAME, false, "no-encryption", 1, true);
    await conn.open();
    return conn;
  };

  const buildVersion = async (conn: SQLiteDBConnection): Promise<number> => {
    try {
      const r = await conn.query("SELECT value FROM meta WHERE key = 'build_version'");
      return Number(r.values?.[0]?.value ?? 0);
    } catch {
      return 0; // pre-v2 DB — no meta.build_version row
    }
  };

  try {
    // Copies every *.db under assets/databases/ into the plugin store; no-op if the
    // directory is missing or the DBs are already there.
    await sqlite.copyFromAssets(false).catch(() => {});

    const exists = await sqlite.isDatabase(FOOD_DB_NAME);
    if (!exists.result) return;

    foodDb = await open();

    // An older unpacked copy won't have been overwritten by copyFromAssets(false). If it's
    // behind the version this build expects, force a re-copy from the APK asset.
    if ((await buildVersion(foodDb)) < FOOD_DB_VERSION) {
      log.info("db", "food.db is stale, re-copying it from the app");
      await sqlite.closeConnection(FOOD_DB_NAME, true).catch(() => {});
      foodDb = null;
      await sqlite.copyFromAssets(true);
      foodDb = await open();
    }
  } catch (err) {
    log.warn("db", "Bundled food database unavailable", err);
    foodDb = null;
  }
}

/** The bundled food DB connection, or null when this build ships without one. */
export function getFoodDb(): SQLiteDBConnection | null {
  return foodDb;
}

export async function clearOwnerData(ownerId: string): Promise<void> {
  if (!db) return;
  await db.execute(`PRAGMA foreign_keys = OFF`);
  await db.run(`DELETE FROM session_blocks WHERE session_id IN (SELECT id FROM sessions WHERE owner_id = ?)`, [ownerId]);
  await db.run(`DELETE FROM sessions WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM planned_blocks WHERE day_id IN (SELECT id FROM split_days WHERE split_id IN (SELECT id FROM splits WHERE owner_id = ?))`, [ownerId]);
  await db.run(`DELETE FROM split_days WHERE split_id IN (SELECT id FROM splits WHERE owner_id = ?)`, [ownerId]);
  await db.run(`DELETE FROM splits WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM exercises WHERE owner_id = ? AND is_core = 0`, [ownerId]);
  await db.run(`DELETE FROM progression_states WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM exercise_progression_settings WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM progression_recipes WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM progression_config WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM analytics_config WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM coach_programs WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM authored_programs WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM checkin_schedules WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM checkin_submissions WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM authored_checkin_schedules WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM coach_messages WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM nutrition_days WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM custom_foods WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM recipes WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM favorite_foods WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM meal_templates WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM weight_entries WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM nutrition_goal WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM coach_nutrition_plans WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM habits WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM habit_entries WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM coach_habits WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM library_items WHERE owner_id = ?`, [ownerId]);
  await db.run(`DELETE FROM coach_library_items WHERE owner_id = ?`, [ownerId]);
  await db.execute(`PRAGMA foreign_keys = ON`);
}

export async function clearAllSqliteData(): Promise<void> {
  if (!db) return;
  // Delete in FK-safe order; CASCADE handles children of sessions and splits.
  await db.execute(`
    PRAGMA foreign_keys = OFF;
    DELETE FROM session_sets;
    DELETE FROM session_exercises;
    DELETE FROM session_blocks;
    DELETE FROM sessions;
    DELETE FROM planned_blocks;
    DELETE FROM split_days;
    DELETE FROM splits;
    DELETE FROM exercises WHERE is_core = 0;
    DELETE FROM coach_programs;
    DELETE FROM authored_programs;
    DELETE FROM checkin_schedules;
    DELETE FROM checkin_submissions;
    DELETE FROM authored_checkin_schedules;
    DELETE FROM coach_messages;
    DELETE FROM nutrition_days;
    DELETE FROM custom_foods;
    DELETE FROM recipes;
    DELETE FROM favorite_foods;
    DELETE FROM meal_templates;
    DELETE FROM weight_entries;
    DELETE FROM nutrition_goal;
    DELETE FROM coach_nutrition_plans;
    DELETE FROM habits;
    DELETE FROM habit_entries;
    DELETE FROM coach_habits;
    DELETE FROM library_items;
    DELETE FROM coach_library_items;
    DELETE FROM food_cache;
    PRAGMA foreign_keys = ON;
  `);
}

/** Exported so unit tests can build the real schema against a non-Capacitor
 * SQLiteDBConnection-shaped test double (see tests/unit/support/nodeSqliteDb.ts) — this is
 * the single source of truth for the schema, tests must never duplicate it. */
export async function createSchemaAndSeed(db: SQLiteDBConnection): Promise<void> {
  await db.execute(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS local_accounts (
      id TEXT PRIMARY KEY NOT NULL,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      avatar_data_url TEXT NULL,
      progress_photo_data_url TEXT NULL,
      height REAL NULL,
      height_unit TEXT NOT NULL DEFAULT 'cm',
      weight REAL NULL,
      weight_unit TEXT NOT NULL DEFAULT 'kg',
      blocks_collapsed_by_default INTEGER NOT NULL DEFAULT 1,
      rest_defaults_json TEXT NOT NULL DEFAULT '{}',
      mobility_lead_side TEXT NOT NULL DEFAULT 'left',
      password_hash TEXT NULL,
      server_user_id TEXT NULL,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      onboarding_step INTEGER NOT NULL DEFAULT 0,
      created_at_ms INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL UNIQUE,
      created_at_ms INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS splits (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      schedule TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS split_days (
      id TEXT PRIMARY KEY NOT NULL,
      split_id TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      name TEXT NULL,
      groups_json TEXT NULL,
      schedule_json TEXT NULL,
      FOREIGN KEY (split_id) REFERENCES splits(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_split_days_unique_order
      ON split_days(split_id, order_index);

    CREATE TABLE IF NOT EXISTS planned_blocks (
      id TEXT PRIMARY KEY NOT NULL,
      day_id TEXT NOT NULL,
      block_type TEXT NOT NULL DEFAULT 'strength',
      order_index INTEGER NOT NULL,
      exercise_name TEXT NULL,
      exercise_id TEXT NULL,
      target_sets INTEGER NULL,
      target_reps INTEGER NULL,
      target_weight REAL NULL,
      activity_name TEXT NULL,
      extra_json TEXT NULL,
      FOREIGN KEY (day_id) REFERENCES split_days(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_planned_blocks_unique_order
      ON planned_blocks(day_id, order_index);

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY NOT NULL,
      started_at_ms INTEGER NOT NULL,
      ended_at_ms INTEGER NULL,
      note TEXT NULL
    );

    CREATE TABLE IF NOT EXISTS session_exercises (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      exercise_id TEXT NULL,
      exercise_name TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE SET NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_session_exercises_unique_order
      ON session_exercises(session_id, order_index);

    CREATE TABLE IF NOT EXISTS session_sets (
      id TEXT PRIMARY KEY NOT NULL,
      exercise_entry_id TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      set_type TEXT NOT NULL,
      reps INTEGER NOT NULL,
      weight REAL NOT NULL,
      note TEXT NULL,
      FOREIGN KEY (exercise_entry_id) REFERENCES session_exercises(id) ON DELETE CASCADE
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_session_sets_unique_order
      ON session_sets(exercise_entry_id, order_index);

    CREATE TABLE IF NOT EXISTS session_blocks (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL,
      block_type TEXT NOT NULL DEFAULT 'strength',
      order_index INTEGER NOT NULL,
      data TEXT NOT NULL DEFAULT '{}'
    );

    -- extra indexes for common reads
    CREATE INDEX IF NOT EXISTS idx_sessions_started
      ON sessions(started_at_ms DESC);

    CREATE INDEX IF NOT EXISTS idx_session_exercises_session
      ON session_exercises(session_id, order_index);

    CREATE INDEX IF NOT EXISTS idx_session_sets_ex_entry
      ON session_sets(exercise_entry_id, order_index);

    CREATE INDEX IF NOT EXISTS idx_exercises_name_nocase
      ON exercises(name COLLATE NOCASE);

    CREATE INDEX IF NOT EXISTS idx_session_blocks_session
      ON session_blocks(session_id, order_index);

    CREATE TABLE IF NOT EXISTS progression_config (
      owner_id TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      PRIMARY KEY (owner_id)
    );

    CREATE TABLE IF NOT EXISTS progression_states (
      owner_id TEXT NOT NULL,
      key TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      updated_at_ms INTEGER NOT NULL,
      PRIMARY KEY (owner_id, key)
    );

    -- Progression algorithms built from blocks (Settings › Progression › Build). Synced JSON.
    CREATE TABLE IF NOT EXISTS progression_recipes (
      owner_id TEXT NOT NULL,
      id TEXT NOT NULL,
      data TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      PRIMARY KEY (owner_id, id)
    );

    -- How each exercise progresses, set by the lifter (algorithm, rep range, goal pace).
    -- Synced as JSON rows, newest wins; deleted rows stay as tombstones until pushed.
    CREATE TABLE IF NOT EXISTS exercise_progression_settings (
      owner_id TEXT NOT NULL,
      key TEXT NOT NULL,
      data TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      PRIMARY KEY (owner_id, key)
    );

    CREATE TABLE IF NOT EXISTS analytics_config (
      owner_id TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      PRIMARY KEY (owner_id)
    );

    -- Training-block tags (adaptive-progression-engine.md §10.3.3) — a user-
    -- authored "this period doesn't count as normal progression" annotation per
    -- exercise, keyed by its own id (not exercise_key) since several can exist
    -- for one exercise over time.
    CREATE TABLE IF NOT EXISTS training_block_tags (
      owner_id TEXT NOT NULL,
      id TEXT NOT NULL,
      exercise_key TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      created_at_ms INTEGER NOT NULL,
      PRIMARY KEY (owner_id, id)
    );

    CREATE INDEX IF NOT EXISTS idx_training_block_tags_exercise
      ON training_block_tags(owner_id, exercise_key);

    -- The lifter's own blocks (training blocks plan, Mesocycle): JSON per block, newest wins on sync.
    CREATE TABLE IF NOT EXISTS mesocycles (
      owner_id TEXT NOT NULL,
      id TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      created_at_ms INTEGER NOT NULL,
      PRIMARY KEY (owner_id, id)
    );

    -- The lifter's own plans with weeks or per-set cells (docs/plan-editor.md): a program with no coach.
    CREATE TABLE IF NOT EXISTS plans (
      owner_id TEXT NOT NULL,
      id TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      created_at_ms INTEGER NOT NULL,
      PRIMARY KEY (owner_id, id)
    );

    CREATE TABLE IF NOT EXISTS algorithm_preferences (
      owner_id TEXT NOT NULL,
      algorithm_id TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}',
      PRIMARY KEY (owner_id, algorithm_id)
    );

    -- Per-drill preference overrides (currently just lead side) set from a
    -- mobility drill's detail sheet — a durable default for that one drill,
    -- ahead of the app-wide Settings default. drill_key is the drill's catalog
    -- id, or a slug of its name for a free-text drill.
    CREATE TABLE IF NOT EXISTS mobility_drill_prefs (
      owner_id TEXT NOT NULL,
      drill_key TEXT NOT NULL,
      lead_side TEXT NOT NULL,
      PRIMARY KEY (owner_id, drill_key)
    );

    -- Read-only local mirror of programs a coach has assigned to this account (PT Studio).
    -- The whole CoachProgram is stored as a JSON blob — never queried by field, kept in
    -- sync by pullAndMergeCoachPrograms() in the sync loop, and never edited on device.
    CREATE TABLE IF NOT EXISTS coach_programs (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      synced_at_ms INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_coach_programs_owner
      ON coach_programs(owner_id);

    -- Programs THIS account authored as a coach (PT Studio). Local-first: edited on device,
    -- pushed to the server via the outbox. recipient_username is null for a template.
    CREATE TABLE IF NOT EXISTS authored_programs (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      recipient_username TEXT NULL,
      recipient_user_id TEXT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );

    CREATE INDEX IF NOT EXISTS idx_authored_programs_owner
      ON authored_programs(owner_id);

    -- Read-only mirror of coach check-in schedules assigned to this account.
    CREATE TABLE IF NOT EXISTS checkin_schedules (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      synced_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_checkin_schedules_owner ON checkin_schedules(owner_id);

    -- This account's own answers to coach check-ins (client-owned, synced to the coach
    -- through /sync/checkins the same way workout sessions are).
    CREATE TABLE IF NOT EXISTS checkin_submissions (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      schedule_id TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE INDEX IF NOT EXISTS idx_checkin_submissions_owner ON checkin_submissions(owner_id, schedule_id);

    -- Schedules THIS account authored as a coach (local-first, pushed via the outbox).
    CREATE TABLE IF NOT EXISTS authored_checkin_schedules (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      recipient_username TEXT NULL,
      recipient_user_id TEXT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE INDEX IF NOT EXISTS idx_authored_checkins_owner ON authored_checkin_schedules(owner_id);

    -- Coach↔client messages (mirror + outgoing). owner_id scopes to the local account.
    CREATE TABLE IF NOT EXISTS coach_messages (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      relationship_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      read_at_ms INTEGER NULL,
      mine INTEGER NOT NULL DEFAULT 0,
      synced INTEGER NOT NULL DEFAULT 0,
      context_date_iso TEXT NULL,
      photo_json TEXT NULL,
      voice_json TEXT NULL,
      kind TEXT NULL,
      card_json TEXT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_coach_messages_thread
      ON coach_messages(owner_id, relationship_id, created_at_ms);

    -- ── Nutrition (client-owned, synced via /sync/nutrition/*) ──────────────────
    -- Each row is a JSON blob of the matching @logit/core type. Last-write-wins by
    -- updated_at_ms, soft-deleted via deleted_at_ms — same as checkin_submissions.

    -- One food-diary day per date. id is "nday_<date>" so two devices converge.
    CREATE TABLE IF NOT EXISTS nutrition_days (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      date_iso TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_nutrition_days_owner_date
      ON nutrition_days(owner_id, date_iso);

    CREATE TABLE IF NOT EXISTS custom_foods (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE INDEX IF NOT EXISTS idx_custom_foods_owner ON custom_foods(owner_id);

    CREATE TABLE IF NOT EXISTS recipes (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE INDEX IF NOT EXISTS idx_recipes_owner ON recipes(owner_id);

    CREATE TABLE IF NOT EXISTS favorite_foods (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE INDEX IF NOT EXISTS idx_favorite_foods_owner ON favorite_foods(owner_id);

    CREATE TABLE IF NOT EXISTS meal_templates (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE INDEX IF NOT EXISTS idx_meal_templates_owner ON meal_templates(owner_id);

    CREATE TABLE IF NOT EXISTS weight_entries (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      date_iso TEXT NOT NULL,
      data_json TEXT NOT NULL,
      created_at_ms INTEGER NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE INDEX IF NOT EXISTS idx_weight_entries_owner
      ON weight_entries(owner_id, date_iso);

    -- Nutrition goal — one row per owner, synced like the profile blob.
    CREATE TABLE IF NOT EXISTS nutrition_goal (
      owner_id TEXT PRIMARY KEY NOT NULL,
      data_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );

    -- Read-only mirror of nutrition plans a coach has assigned (PT Studio). Same shape as
    -- coach_programs; the sync loop's pullAndMergeCoachNutritionPlan is the only writer.
    CREATE TABLE IF NOT EXISTS coach_nutrition_plans (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      synced_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_coach_nutrition_plans_owner ON coach_nutrition_plans(owner_id);

    -- Foods pulled from the online Open Food Facts lookup, kept for offline reuse. Reference
    -- data: shared across owners, never synced. Mirrors the bundled food.db 'foods' shape.
    CREATE TABLE IF NOT EXISTS food_cache (
      id           TEXT PRIMARY KEY NOT NULL,
      source       TEXT NOT NULL,
      name         TEXT NOT NULL,
      brand        TEXT NULL,
      barcode      TEXT NULL,
      kcal_100g    REAL NOT NULL,
      protein_100g REAL NOT NULL,
      carb_100g    REAL NOT NULL,
      fat_100g     REAL NOT NULL,
      serving_json TEXT NOT NULL DEFAULT '[]',
      nutrients_json TEXT NULL,
      cached_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_food_cache_barcode ON food_cache(barcode) WHERE barcode IS NOT NULL;

    -- ── Habits (client-owned) ─────────────────────────────────────────────────
    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE INDEX IF NOT EXISTS idx_habits_owner ON habits(owner_id);

    CREATE TABLE IF NOT EXISTS habit_entries (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      habit_id TEXT NOT NULL,
      date_iso TEXT NOT NULL,
      data_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      deleted_at_ms INTEGER NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_habit_entries_owner_habit_date
      ON habit_entries(owner_id, habit_id, date_iso) WHERE deleted_at_ms IS NULL;

    -- Read-only mirror of habits a coach has assigned (PT Studio). Same shape as
    -- coach_nutrition_plans; the sync loop's pullAndMergeAssignedHabits is the only writer.
    CREATE TABLE IF NOT EXISTS coach_habits (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      data_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL,
      synced_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_coach_habits_owner ON coach_habits(owner_id);

    -- Your own cardio activities and mobility drills (library, 2026-11). Strength
    -- exercises stay in the exercises table. data_json is the whole item.
    CREATE TABLE IF NOT EXISTS library_items (
      id TEXT PRIMARY KEY NOT NULL,
      owner_id TEXT NULL,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      data_json TEXT NOT NULL,
      updated_at_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_library_items_owner ON library_items(owner_id, kind);

    -- Read-only copy of what this account's coaches share with it, replaced whole on
    -- every fetch. Any kind, strength included.
    CREATE TABLE IF NOT EXISTS coach_library_items (
      owner_id TEXT NOT NULL,
      id TEXT NOT NULL,
      coach_id TEXT NOT NULL,
      coach_name TEXT NOT NULL,
      kind TEXT NOT NULL,
      data_json TEXT NOT NULL,
      via_program INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (owner_id, coach_id, id)
    );
  `);

  await migrateSessionSets(db);
  await migrateExercises(db);
  await migrateExercisesToBlocks(db);
  await migrateOwnerIds(db);
  await migrateMuscleGroups(db);
  await migrateExerciseType(db);
  await migrateMachines(db);
  await migrateSessionFlags(db);
  await migrateSessionNote(db);
  await migrateSessionNameSource(db);
  await migrateSessionPlace(db);
  await migrateCoachMessageContext(db);
  await migrateProgressPhoto(db);
  await migrateMobilityLeadSide(db);
  await migrateSplitGroups(db);
  await migrateSplitSchedule(db);
  await migrateExerciseLibraryFields(db);
  await migrateFoodCacheNutrients(db);
  await seedExercises(db);
  await seedLibraryBank(db);
  await applyBankFixes(db);
}

// Nutrients (2026-11): fibre, sugar, sat fat, salt, vitamins and minerals of a cached
// online food, as the FoodRef's `nutrients` JSON.
async function migrateFoodCacheNutrients(db: SQLiteDBConnection): Promise<void> {
  try {
    await db.run("ALTER TABLE food_cache ADD COLUMN nutrients_json TEXT NULL", []);
  } catch { /* column already exists */ }
}

// Library (2026-11): cues and equipment on exercises. Built-ins get theirs from the bank
// in code when the columns are empty (see exerciseRepo.sqlite.ts).
async function migrateExerciseLibraryFields(db: SQLiteDBConnection): Promise<void> {
  for (const sql of [
    "ALTER TABLE exercises ADD COLUMN cues TEXT NULL",
    "ALTER TABLE exercises ADD COLUMN equipment TEXT NULL",
    "ALTER TABLE exercises ADD COLUMN updated_at_ms INTEGER NULL",
    // 2026-12: your own video link (it was dropped on save); built-ins fall back to the bank's.
    "ALTER TABLE exercises ADD COLUMN video_url TEXT NULL",
  ]) {
    try {
      await db.run(sql, []);
    } catch { /* column already exists */ }
  }
}

/**
 * Adds LogIt bank exercises this install doesn't have yet. Never changes a row that's
 * there (you may have set its machines or muscles), and skips a name you've already used
 * for an exercise of your own (names are unique in this table). Runs once per bank version.
 */
export async function seedLibraryBank(db: SQLiteDBConnection): Promise<void> {
  const key = `library_bank_v${LIBRARY_BANK_VERSION}`;
  const done = await db.query(`SELECT 1 FROM meta WHERE key = ?`, [key]);
  if ((done.values?.length ?? 0) > 0) return;
  // 100 rows a statement: one bridge call each instead of one per exercise, under SQLite's old 999-variable limit.
  for (let i = 0; i < CORE_EXERCISES.length; i += 100) {
    const batch = CORE_EXERCISES.slice(i, i + 100);
    await db.run(
      `INSERT OR IGNORE INTO exercises(id, name, notes, is_core, created_at_ms, primary_muscles, secondary_muscles, exercise_type)
       VALUES ${batch.map(() => "(?, ?, NULL, 1, 0, ?, ?, ?)").join(", ")}`,
      batch.flatMap((ex) => [ex.id, ex.name, JSON.stringify(ex.primaryMuscles), JSON.stringify(ex.secondaryMuscles), ex.exerciseType ?? "normal"]),
    );
  }
  await db.run(`INSERT INTO meta(key, value) VALUES(?, '1') ON CONFLICT(key) DO UPDATE SET value = '1'`, [key]);
}

/**
 * Seeding never changes a row that's there, so a fix to a built-in in the bank needs this to
 * reach phones (2026-12: Pull-Up, Dips, Plank and Hanging Leg Raise had no bodyweight type;
 * Hip Adduction was tagged glutes). Only rows still on the old value change, so your own
 * edits stay. Runs once.
 */
export async function applyBankFixes(db: SQLiteDBConnection): Promise<void> {
  const key = "library_bank_fixes_2026_12";
  const done = await db.query(`SELECT 1 FROM meta WHERE key = ?`, [key]);
  if ((done.values?.length ?? 0) > 0) return;
  // One statement: one bridge call per row (39) ran the first start after the update past initSqlite's 10 s limit.
  const typed = CORE_EXERCISES.filter((ex) => ex.exerciseType && ex.exerciseType !== "normal");
  await db.run(
    `UPDATE exercises SET exercise_type = CASE id ${typed.map(() => "WHEN ? THEN ?").join(" ")} END
     WHERE id IN (${typed.map(() => "?").join(", ")}) AND is_core = 1 AND (exercise_type IS NULL OR exercise_type = 'normal')`,
    [...typed.flatMap((ex) => [ex.id, ex.exerciseType]), ...typed.map((ex) => ex.id)],
  );
  await db.run(
    `UPDATE exercises SET primary_muscles = '["adductors"]' WHERE id = 'core_hip_adduction' AND is_core = 1 AND primary_muscles = '["glutes"]'`,
    [],
  );
  await db.run(
    `UPDATE exercises SET secondary_muscles = '["back","hamstrings","adductors"]' WHERE id = 'core_sumo_deadlift' AND is_core = 1 AND secondary_muscles = '["back","hamstrings"]'`,
    [],
  );
  await db.run(`INSERT INTO meta(key, value) VALUES(?, '1') ON CONFLICT(key) DO UPDATE SET value = '1'`, [key]);
}

async function migrateProgressPhoto(db: SQLiteDBConnection): Promise<void> {
  try {
    await db.run(`ALTER TABLE local_accounts ADD COLUMN progress_photo_data_url TEXT NULL`, []);
  } catch { /* column already exists */ }
}

// Supersets / circuits and mobility drills in split days (2026-11): the day's groups as
// JSON, and per block the group id plus a drill's metric, sides and targets.
async function migrateSplitGroups(db: SQLiteDBConnection): Promise<void> {
  for (const sql of [
    "ALTER TABLE split_days ADD COLUMN groups_json TEXT NULL",
    "ALTER TABLE planned_blocks ADD COLUMN extra_json TEXT NULL",
  ]) {
    try {
      await db.run(sql, []);
    } catch { /* column already exists */ }
  }
}

// Rest days, weekdays and same-day workouts (2026-11): the split's schedule mode, and per
// day { rest, sameDayAsPrevious, weekday } as JSON.
async function migrateSplitSchedule(db: SQLiteDBConnection): Promise<void> {
  for (const sql of [
    "ALTER TABLE splits ADD COLUMN schedule TEXT NULL",
    "ALTER TABLE split_days ADD COLUMN schedule_json TEXT NULL",
  ]) {
    try {
      await db.run(sql, []);
    } catch { /* column already exists */ }
  }
}

async function migrateMobilityLeadSide(db: SQLiteDBConnection): Promise<void> {
  try {
    await db.run(
      `ALTER TABLE local_accounts ADD COLUMN mobility_lead_side TEXT NOT NULL DEFAULT 'left'`,
      [],
    );
  } catch { /* column already exists */ }
}

async function migrateExerciseType(db: SQLiteDBConnection): Promise<void> {
  try {
    await db.run(`ALTER TABLE exercises ADD COLUMN exercise_type TEXT NOT NULL DEFAULT 'normal'`, []);
  } catch { /* column already exists */ }
}

async function migrateMachines(db: SQLiteDBConnection): Promise<void> {
  const additions = [
    "ALTER TABLE exercises ADD COLUMN machines TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE exercises ADD COLUMN default_machine_id TEXT NULL",
  ];
  for (const sql of additions) {
    try { await db.run(sql, []); } catch { /* column already exists */ }
  }
}

async function migrateSessionFlags(db: SQLiteDBConnection): Promise<void> {
  try {
    await db.run(`ALTER TABLE sessions ADD COLUMN exclude_from_progression INTEGER NOT NULL DEFAULT 0`, []);
  } catch { /* column already exists */ }
}

async function migrateSessionNote(db: SQLiteDBConnection): Promise<void> {
  try {
    await db.run(`ALTER TABLE sessions ADD COLUMN note TEXT NULL`, []);
  } catch { /* column already exists */ }
}

// A session's own name and the split/program day it came from (with the plan, as JSON).
async function migrateSessionNameSource(db: SQLiteDBConnection): Promise<void> {
  for (const sql of [
    `ALTER TABLE sessions ADD COLUMN name TEXT NULL`,
    `ALTER TABLE sessions ADD COLUMN source_json TEXT NULL`,
  ]) {
    try { await db.run(sql, []); } catch { /* column already exists */ }
  }
}

// Where a workout was done (My gym) and whether "Where are you today?" was answered.
async function migrateSessionPlace(db: SQLiteDBConnection): Promise<void> {
  for (const sql of [
    `ALTER TABLE sessions ADD COLUMN place_id TEXT NULL`,
    `ALTER TABLE sessions ADD COLUMN place_asked INTEGER NOT NULL DEFAULT 0`,
  ]) {
    try { await db.run(sql, []); } catch { /* column already exists */ }
  }
}

async function migrateCoachMessageContext(db: SQLiteDBConnection): Promise<void> {
  try {
    await db.run(`ALTER TABLE coach_messages ADD COLUMN context_date_iso TEXT NULL`, []);
  } catch { /* column already exists */ }
  try {
    await db.run(`ALTER TABLE coach_messages ADD COLUMN photo_json TEXT NULL`, []);
  } catch { /* column already exists */ }
  try {
    await db.run(`ALTER TABLE coach_messages ADD COLUMN voice_json TEXT NULL`, []);
  } catch { /* column already exists */ }
  // Program swaps (canvas SW1): a message's kind and card, kept for sending later.
  for (const sql of [`ALTER TABLE coach_messages ADD COLUMN kind TEXT NULL`, `ALTER TABLE coach_messages ADD COLUMN card_json TEXT NULL`]) {
    try { await db.run(sql, []); } catch { /* column already exists */ }
  }
}

async function migrateOwnerIds(db: SQLiteDBConnection): Promise<void> {
  const additions = [
    "ALTER TABLE sessions ADD COLUMN owner_id TEXT NULL",
    "ALTER TABLE splits ADD COLUMN owner_id TEXT NULL",
    "ALTER TABLE exercises ADD COLUMN owner_id TEXT NULL",
    "ALTER TABLE local_accounts ADD COLUMN password_hash TEXT NULL",
    "ALTER TABLE local_accounts ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE local_accounts ADD COLUMN onboarding_step INTEGER NOT NULL DEFAULT 0",
  ];
  for (const sql of additions) {
    try { await db.run(sql, []); } catch { /* column already exists */ }
  }
}

async function migrateExercisesToBlocks(db: SQLiteDBConnection): Promise<void> {
  const done = await db.query(`SELECT 1 FROM meta WHERE key = 'blocks_migrated_v1'`, []);
  if ((done.values?.length ?? 0) > 0) return;

  // Convert each session_exercise row into a session_blocks row with JSON data
  const exRes = await db.query(
    `SELECT id, session_id, order_index, exercise_id, exercise_name FROM session_exercises`,
    [],
  );
  const exRows = (exRes.values ?? []) as any[];

  for (const ex of exRows) {
    const setsRes = await db.query(
      `SELECT id, order_index, set_type, reps, weight, note, completed,
              rest_duration_ms, rest_started_at_ms
       FROM session_sets WHERE exercise_entry_id = ?`,
      [ex.id],
    );
    const sets = ((setsRes.values ?? []) as any[]).map((s) => ({
      id: s.id,
      setType: s.set_type ?? "normal",
      reps: s.reps ?? 0,
      weight: s.weight ?? 0,
      note: s.note ?? null,
      orderIndex: s.order_index ?? 0,
      completed: s.completed === 1,
      restDurationMs: s.rest_duration_ms ?? undefined,
      restStartedAtMs: s.rest_started_at_ms ?? null,
    }));

    const data = JSON.stringify({
      exerciseName: ex.exercise_name,
      exerciseId: ex.exercise_id ?? undefined,
      sets,
    });

    await db.run(
      `INSERT OR IGNORE INTO session_blocks(id, session_id, block_type, order_index, data)
       VALUES(?, ?, 'strength', ?, ?)`,
      [ex.id, ex.session_id, ex.order_index, data],
    );
  }

  await db.run(
    `INSERT INTO meta(key, value) VALUES('blocks_migrated_v1', '1')
     ON CONFLICT(key) DO UPDATE SET value = '1'`,
    [],
  );
}

async function migrateExercises(db: SQLiteDBConnection): Promise<void> {
  const additions = [
    "ALTER TABLE exercises ADD COLUMN notes TEXT NULL",
    "ALTER TABLE exercises ADD COLUMN is_core INTEGER NOT NULL DEFAULT 0",
  ];
  for (const sql of additions) {
    try {
      await db.run(sql, []);
    } catch {
      // Column already exists — safe to ignore
    }
  }
}

async function migrateMuscleGroups(db: SQLiteDBConnection): Promise<void> {
  const additions = [
    "ALTER TABLE exercises ADD COLUMN primary_muscles TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE exercises ADD COLUMN secondary_muscles TEXT NOT NULL DEFAULT '[]'",
  ];
  for (const sql of additions) {
    try { await db.run(sql, []); } catch { /* column already exists */ }
  }

  // Backfill known core exercises with muscle group data
  const done = await db.query(`SELECT 1 FROM meta WHERE key = 'muscles_seeded_v1'`, []);
  if ((done.values?.length ?? 0) > 0) return;

  for (const ex of CORE_EXERCISE_DATA) {
    await db.run(
      `UPDATE exercises SET primary_muscles = ?, secondary_muscles = ? WHERE name = ?`,
      [JSON.stringify(ex.primary), JSON.stringify(ex.secondary), ex.name],
    );
  }

  await db.run(
    `INSERT INTO meta(key, value) VALUES('muscles_seeded_v1', '1')
     ON CONFLICT(key) DO UPDATE SET value = '1'`,
    [],
  );
}

async function migrateSessionSets(db: SQLiteDBConnection): Promise<void> {
  const additions = [
    "ALTER TABLE session_sets ADD COLUMN completed INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE session_sets ADD COLUMN rest_duration_ms INTEGER NULL",
    "ALTER TABLE session_sets ADD COLUMN rest_started_at_ms INTEGER NULL",
  ];
  for (const sql of additions) {
    try {
      await db.run(sql, []);
    } catch {
      // Column already exists — safe to ignore
    }
  }
}

type CoreExerciseData = {
  name: string;
  primary: string[];
  secondary: string[];
};

const CORE_EXERCISE_DATA: CoreExerciseData[] = [
  { name: "Bench Press",            primary: ["chest"],              secondary: ["triceps", "shoulders"] },
  { name: "Incline Bench Press",    primary: ["chest", "shoulders"], secondary: ["triceps"] },
  { name: "Squat",                  primary: ["quads", "glutes"],    secondary: ["hamstrings", "core"] },
  { name: "Front Squat",            primary: ["quads"],              secondary: ["glutes", "core"] },
  { name: "Deadlift",               primary: ["back", "glutes"],     secondary: ["hamstrings", "quads", "core", "forearms"] },
  { name: "Romanian Deadlift",      primary: ["hamstrings", "glutes"], secondary: ["back", "core"] },
  { name: "Overhead Press",         primary: ["shoulders"],          secondary: ["triceps", "core"] },
  { name: "Pull-Up",                primary: ["back", "biceps"],     secondary: ["shoulders", "core"] },
  { name: "Lat Pulldown",           primary: ["back"],               secondary: ["biceps", "shoulders"] },
  { name: "Barbell Row",            primary: ["back"],               secondary: ["biceps", "shoulders", "core"] },
  { name: "Dumbbell Row",           primary: ["back"],               secondary: ["biceps"] },
  { name: "Chest Fly",              primary: ["chest"],              secondary: ["shoulders"] },
  { name: "Lateral Raise",          primary: ["shoulders"],          secondary: [] },
  { name: "Rear Delt Fly",          primary: ["shoulders", "back"],  secondary: [] },
  { name: "Bicep Curl",             primary: ["biceps"],             secondary: ["forearms"] },
  { name: "Hammer Curl",            primary: ["biceps", "forearms"], secondary: [] },
  { name: "Tricep Pushdown",        primary: ["triceps"],            secondary: [] },
  { name: "Skullcrusher",           primary: ["triceps"],            secondary: [] },
  { name: "Leg Press",              primary: ["quads", "glutes"],    secondary: ["hamstrings"] },
  { name: "Leg Curl",               primary: ["hamstrings"],         secondary: [] },
  { name: "Leg Extension",          primary: ["quads"],              secondary: [] },
  { name: "Calf Raise",             primary: ["calves"],             secondary: [] },
  { name: "Plank",                  primary: ["core"],               secondary: [] },
  { name: "Hanging Leg Raise",      primary: ["core"],               secondary: [] },
  { name: "Machine French Press",   primary: ["triceps"],            secondary: [] },
  { name: "Pec Deck",               primary: ["chest"],              secondary: ["shoulders"] },
  { name: "JM Press",               primary: ["triceps"],            secondary: ["chest"] },
  { name: "T-Bar Row",              primary: ["back"],               secondary: ["biceps", "shoulders"] },
  { name: "Hip Abduction",          primary: ["glutes"],             secondary: [] },
  { name: "Hip Adduction",          primary: ["adductors"],             secondary: [] },
  { name: "Machine Back Extension", primary: ["back", "glutes"],     secondary: ["hamstrings"] },
  { name: "Dips",                   primary: ["chest", "triceps"],   secondary: ["shoulders"] },
];

/**
 * Deterministic id for a core (bundled) exercise, same on every device — never
 * createId()'s random one. A session logged on one install and synced to another (or a
 * fresh reinstall of the same account) needs "Bench Press" to resolve to the *same* id
 * everywhere; a random id per-seed meant every fresh install/new device generated its own,
 * permanently breaking the exerciseId on any already-synced history the moment it landed
 * (muscle-map/progression-history lookups match by id first — see muscleFocus.ts).
 */
function coreExerciseId(name: string): string {
  return `core_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")}`;
}

async function seedExercises(db: SQLiteDBConnection): Promise<void> {
  const res = await db.query(`SELECT 1 FROM exercises LIMIT 1`, []);
  if ((res.values?.length ?? 0) > 0) {
    // Mark known core exercises by name for existing installs
    const names = CORE_EXERCISE_DATA.map((e) => e.name);
    const placeholders = names.map(() => "?").join(", ");
    await db.run(
      `UPDATE exercises SET is_core = 1 WHERE name IN (${placeholders})`,
      names,
    );
    return;
  }

  for (const ex of CORE_EXERCISE_DATA) {
    await db.run(
      `INSERT INTO exercises(id, name, notes, is_core, created_at_ms, primary_muscles, secondary_muscles)
       VALUES(?, ?, NULL, 1, 0, ?, ?)`,
      [coreExerciseId(ex.name), ex.name, JSON.stringify(ex.primary), JSON.stringify(ex.secondary)],
    );
  }
}
