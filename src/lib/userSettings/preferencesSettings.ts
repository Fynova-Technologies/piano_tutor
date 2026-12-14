import {
  DEFAULT_PREFERENCES,
  type AppearanceMode as UserAppearanceMode,
  type ColorTheme,
  type Language,
  type MusicNotation,
  type PracticeGoal,
  type SkillFocus as UserSkillFocus,
  type UIScale as UserUiScale,
  type UserPreferences,
} from "@/types/preferences";

export const PREFERENCES_KEY = "piano_preferences_v1";
export const USER_PREFERENCES_KEY = "keynata_user_preferences_v1";

export type AppearanceMode = "system" | "light" | "dark";
export type SheetTheme = "cream" | "white" | "dark";
export type UiScale = "comfortable" | "compact" | "large";
export type PracticeGoalMinutes = 15 | 30 | 60;
export type SkillFocus = "sight_reading" | "rhythm" | "technique" | "improvisation";

export type AppPreferences = {
  appearance: AppearanceMode;
  sheetTheme: SheetTheme;
  uiScale: UiScale;
  practiceGoalMinutes: PracticeGoalMinutes;
  skillFocus: SkillFocus[];
  notifyReminderEnabled: boolean;
  notifyReminderTime: string;
  notifyStreakAlerts: boolean;
  notifyAssignmentDeadlines: boolean;
  language: string;
  musicNotationLocale: "english" | "german" | "italian";
};

export const defaultPreferences: AppPreferences = {
  appearance: "light",
  sheetTheme: "cream",
  uiScale: "comfortable",
  practiceGoalMinutes: 30,
  skillFocus: ["sight_reading", "rhythm"],
  notifyReminderEnabled: true,
  notifyReminderTime: "18:00",
  notifyStreakAlerts: true,
  notifyAssignmentDeadlines: true,
  language: "en",
  musicNotationLocale: "english",
};

const SKILL_SET = new Set<SkillFocus>([
  "sight_reading",
  "rhythm",
  "technique",
  "improvisation",
]);

const APPEARANCE_SET = new Set<AppearanceMode>(["system", "light", "dark"]);
const SHEET_THEME_SET = new Set<SheetTheme>(["cream", "white", "dark"]);
const UI_SCALE_SET = new Set<UiScale>(["comfortable", "compact", "large"]);
const GOAL_MINUTES_SET = new Set<PracticeGoalMinutes>([15, 30, 60]);
const NOTATION_LOCALE_SET = new Set<AppPreferences["musicNotationLocale"]>([
  "english",
  "german",
  "italian",
]);
const USER_LANGUAGE_SET = new Set<Language>(["en", "ne", "es", "ja"]);

function mergeSection<T extends object>(defaults: T, raw: unknown): T {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...defaults };
  }
  const src = raw as Partial<T>;
  const out = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    if (src[key] !== undefined) {
      out[key] = src[key] as T[keyof T];
    }
  }
  return out;
}

export function deepMergeUserPreferences(
  defaults: UserPreferences,
  overrides: Partial<UserPreferences>
): UserPreferences {
  return {
    appearance: mergeSection(defaults.appearance, overrides.appearance),
    learning: mergeSection(defaults.learning, overrides.learning),
    notifications: mergeSection(defaults.notifications, overrides.notifications),
    localization: mergeSection(defaults.localization, overrides.localization),
    accountExperience: mergeSection(
      defaults.accountExperience,
      overrides.accountExperience
    ),
    accessibility: mergeSection(defaults.accessibility, overrides.accessibility),
  };
}

export function userPreferencesToAppPreferences(
  prefs: UserPreferences
): AppPreferences {
  const mode = APPEARANCE_SET.has(prefs.appearance?.mode as AppearanceMode)
    ? (prefs.appearance.mode as AppearanceMode)
    : defaultPreferences.appearance;

  const rawSheet = prefs.appearance?.sheetTheme;
  const sheetTheme: SheetTheme =
    rawSheet === "dark" ? "dark" : rawSheet === "minimal" ? "white" : "cream";

  const rawScale = prefs.appearance?.uiScale;
  const uiScale: UiScale =
    rawScale === "compact"
      ? "compact"
      : rawScale === "large"
        ? "large"
        : "comfortable";

  const parsedGoal = Number(prefs.learning?.practiceGoal);
  const practiceGoalMinutes: PracticeGoalMinutes = GOAL_MINUTES_SET.has(
    parsedGoal as PracticeGoalMinutes
  )
    ? (parsedGoal as PracticeGoalMinutes)
    : defaultPreferences.practiceGoalMinutes;

  const rawSkills = Array.isArray(prefs.learning?.skillFocus)
    ? prefs.learning.skillFocus.filter((s): s is SkillFocus =>
        SKILL_SET.has(s as SkillFocus)
      )
    : [];
  const skillFocus =
    rawSkills.length > 0
      ? [...new Set(rawSkills)]
      : [...defaultPreferences.skillFocus];

  const musicNotationLocale: AppPreferences["musicNotationLocale"] =
    prefs.localization?.musicNotation === "solfege" ? "italian" : "english";

  return {
    appearance: mode,
    sheetTheme,
    uiScale,
    practiceGoalMinutes,
    skillFocus,
    notifyReminderEnabled: Boolean(
      prefs.notifications?.practiceReminders ??
        defaultPreferences.notifyReminderEnabled
    ),
    notifyReminderTime:
      typeof prefs.notifications?.reminderTime === "string" &&
      prefs.notifications.reminderTime
        ? prefs.notifications.reminderTime
        : defaultPreferences.notifyReminderTime,
    notifyStreakAlerts: Boolean(
      prefs.notifications?.streakAlerts ?? defaultPreferences.notifyStreakAlerts
    ),
    notifyAssignmentDeadlines: Boolean(
      prefs.notifications?.assignmentDeadlines ??
        defaultPreferences.notifyAssignmentDeadlines
    ),
    language:
      typeof prefs.localization?.language === "string" &&
      prefs.localization.language
        ? prefs.localization.language
        : defaultPreferences.language,
    musicNotationLocale,
  };
}

export function appPreferencesToUserPreferences(
  app: AppPreferences,
  existing?: UserPreferences
): UserPreferences {
  const base = existing ?? DEFAULT_PREFERENCES;

  const mode: UserAppearanceMode = APPEARANCE_SET.has(app.appearance)
    ? app.appearance
    : base.appearance.mode;

  let sheetTheme: ColorTheme = base.appearance.sheetTheme;
  if (app.sheetTheme === "dark") sheetTheme = "dark";
  else if (app.sheetTheme === "white") sheetTheme = "minimal";
  else if (app.sheetTheme === "cream" && base.appearance.sheetTheme !== "sepia") {
    sheetTheme = "classic";
  }

  const uiScale: UserUiScale =
    app.uiScale === "compact"
      ? "compact"
      : app.uiScale === "large"
        ? "large"
        : "default";

  const practiceGoal: PracticeGoal =
    app.practiceGoalMinutes === 15
      ? "15"
      : app.practiceGoalMinutes === 60
        ? "60"
        : "30";

  const skillFocus: UserSkillFocus[] = Array.isArray(app.skillFocus)
    ? (app.skillFocus.filter((s) => SKILL_SET.has(s)) as UserSkillFocus[])
    : base.learning.skillFocus;

  const language: Language = USER_LANGUAGE_SET.has(app.language as Language)
    ? (app.language as Language)
    : base.localization.language;

  const musicNotation: MusicNotation =
    app.musicNotationLocale === "italian" ? "solfege" : "letter";

  return {
    ...base,
    appearance: {
      mode,
      sheetTheme,
      uiScale,
    },
    learning: {
      practiceGoal,
      skillFocus: skillFocus.length > 0 ? skillFocus : base.learning.skillFocus,
    },
    notifications: {
      ...base.notifications,
      practiceReminders: Boolean(app.notifyReminderEnabled),
      reminderTime: app.notifyReminderTime || base.notifications.reminderTime,
      streakAlerts: Boolean(app.notifyStreakAlerts),
      assignmentDeadlines: Boolean(app.notifyAssignmentDeadlines),
    },
    localization: {
      language,
      musicNotation,
    },
  };
}

export function extractUserPreferences(raw: unknown): UserPreferences {
  if (!raw || typeof raw !== "object") return DEFAULT_PREFERENCES;
  const obj = raw as Record<string, unknown>;

  if (obj.userPreferences && typeof obj.userPreferences === "object") {
    return deepMergeUserPreferences(
      DEFAULT_PREFERENCES,
      obj.userPreferences as Partial<UserPreferences>
    );
  }

  if (
    obj.appearance &&
    typeof obj.appearance === "object" &&
    !Array.isArray(obj.appearance)
  ) {
    return deepMergeUserPreferences(
      DEFAULT_PREFERENCES,
      obj as Partial<UserPreferences>
    );
  }

  return appPreferencesToUserPreferences(coerceAppPreferences(obj));
}

export function buildUnifiedPreferencesDocument(
  userPrefs: UserPreferences,
  appPrefsOverride?: AppPreferences
): Record<string, unknown> {
  const flat = appPrefsOverride ?? userPreferencesToAppPreferences(userPrefs);
  return {
    ...flat,
    userPreferences: userPrefs,
  };
}

export function loadLocalUserPreferences(): UserPreferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  try {
    const raw = localStorage.getItem(USER_PREFERENCES_KEY);
    if (raw) {
      return extractUserPreferences(JSON.parse(raw));
    }
    const legacyFlatRaw = localStorage.getItem(PREFERENCES_KEY);
    if (legacyFlatRaw) {
      return extractUserPreferences(JSON.parse(legacyFlatRaw));
    }
    return DEFAULT_PREFERENCES;
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveLocalUserPreferences(prefs: UserPreferences): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(USER_PREFERENCES_KEY, JSON.stringify(prefs));
    localStorage.setItem(
      PREFERENCES_KEY,
      JSON.stringify(userPreferencesToAppPreferences(prefs))
    );
  } catch {
    // ignore quota errors
  }
}

export function loadPreferences(): AppPreferences {
  if (typeof window === "undefined") return defaultPreferences;
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (raw) {
      return coerceAppPreferences(JSON.parse(raw));
    }
    const userRaw = localStorage.getItem(USER_PREFERENCES_KEY);
    if (userRaw) {
      return userPreferencesToAppPreferences(
        extractUserPreferences(JSON.parse(userRaw))
      );
    }
    return defaultPreferences;
  } catch {
    return defaultPreferences;
  }
}

export function savePreferences(p: AppPreferences): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(p));
    const existing = loadLocalUserPreferences();
    const updatedUserPrefs = appPreferencesToUserPreferences(p, existing);
    localStorage.setItem(
      USER_PREFERENCES_KEY,
      JSON.stringify(updatedUserPrefs)
    );
  } catch {
    // ignore quota errors
  }
}

export function mergeAppPreferencesPartial(
  partial: Partial<AppPreferences> | null | undefined
): AppPreferences {
  if (!partial || typeof partial !== "object") return { ...defaultPreferences };
  const merged: AppPreferences = { ...defaultPreferences, ...partial };
  if (!APPEARANCE_SET.has(merged.appearance)) {
    merged.appearance = defaultPreferences.appearance;
  }
  if (!SHEET_THEME_SET.has(merged.sheetTheme)) {
    merged.sheetTheme = defaultPreferences.sheetTheme;
  }
  if (!UI_SCALE_SET.has(merged.uiScale)) {
    merged.uiScale = defaultPreferences.uiScale;
  }
  if (!GOAL_MINUTES_SET.has(merged.practiceGoalMinutes)) {
    merged.practiceGoalMinutes = defaultPreferences.practiceGoalMinutes;
  }
  if (!NOTATION_LOCALE_SET.has(merged.musicNotationLocale)) {
    merged.musicNotationLocale = defaultPreferences.musicNotationLocale;
  }
  if (Array.isArray(partial.skillFocus)) {
    merged.skillFocus = [
      ...new Set(
        partial.skillFocus.filter((s): s is SkillFocus =>
          SKILL_SET.has(s as SkillFocus)
        )
      ),
    ];
    if (merged.skillFocus.length === 0)
      merged.skillFocus = [...defaultPreferences.skillFocus];
  } else if (!Array.isArray(merged.skillFocus)) {
    merged.skillFocus = [...defaultPreferences.skillFocus];
  }
  return merged;
}

export function coerceAppPreferences(raw: unknown): AppPreferences {
  if (!raw || typeof raw !== "object") return defaultPreferences;
  const obj = raw as Record<string, unknown>;
  if (
    obj.appearance &&
    typeof obj.appearance === "object" &&
    !Array.isArray(obj.appearance)
  ) {
    return userPreferencesToAppPreferences(extractUserPreferences(obj));
  }
  return mergeAppPreferencesPartial(raw as Partial<AppPreferences>);
}
