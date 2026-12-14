const STORAGE_KEY = "practice_sessions";
const OWNER_KEY = "practice_sessions_owner";
const MAX_LOCAL_SESSIONS = 200;
const CHALLENGE_CREDITED_PREFIX = "keynata_challenge_credited_v1";

const SEASONAL_CHALLENGE_IDS = new Set<string>([
  "22222222-0000-4000-8000-000000000120",
  "22222222-0000-4000-8000-000000000121",
  "22222222-0000-4000-8000-000000000122",
  "22222222-0000-4000-8000-000000000123",
  "22222222-0000-4000-8000-000000000007",
  "22222222-0000-4000-8000-000000000008",
  "22222222-0000-4000-8000-000000000012",
  "22222222-0000-4000-8000-000000000013",
  "song-twinkle-twinkle-easy-piano",
  "song-happy-birthday-public-domain",
  "song-aura-lee-traditional",
  "song-auld-lang-syne-traditional",
  "song-scarborough-fair-traditional",
  "song-danny-boy-londonderry-air",
  "song-house-of-the-rising-sun-folk",
  "song-sakura-sakura-japanese-folk",
  "song-resham-firiri-nepali-folk",
  "song-korobeiniki-russian-folk",
  "song-arirang-korean-folk",
  "song-shenandoah-traditional",
  "song-we-wish-you-a-merry-christmas",
  "song-joy-to-the-world-handel",
  "song-deck-the-halls-traditional",
  "song-o-holy-night-adam",
  "song-o-come-all-ye-faithful",
  "song-dance-of-the-sugar-plum-fairy-tchaikovsky",
  "song-hark-the-herald-angels-sing",
  "song-waltz-of-the-flowers-tchaikovsky",
  "song-hallelujah-chorus-theme-handel",
  "song-la-cucaracha-traditional",
]);

const SEASONAL_CHALLENGE_FILES = new Set<string>([
  "/musicxml/library/greensleeves-traditional.musicxml",
  "/musicxml/library/amazing-grace-traditional.musicxml",
  "/musicxml/library/silent-night-gruber.musicxml",
  "/musicxml/library/jingle-bells-pierpont.musicxml",
  "/library/bella_ciao.mxl",
  "/library/bella_ciao_-_la_casa_de_papel.mxl",
  "/library/carol_of_the_bells.mxl",
  "/library/carol_of_the_bells_easy_piano.mxl",
  "/musicxml/library/twinkle-twinkle-easy-piano.musicxml",
  "/musicxml/library/happy-birthday-public-domain.musicxml",
  "/musicxml/library/aura-lee-traditional.musicxml",
  "/musicxml/library/auld-lang-syne-traditional.musicxml",
  "/musicxml/library/scarborough-fair-traditional.musicxml",
  "/musicxml/library/danny-boy-londonderry-air.musicxml",
  "/musicxml/library/house-of-the-rising-sun-folk.musicxml",
  "/musicxml/library/sakura-sakura-japanese-folk.musicxml",
  "/musicxml/library/resham-firiri-nepali-folk.musicxml",
  "/musicxml/library/korobeiniki-russian-folk.musicxml",
  "/musicxml/library/arirang-korean-folk.musicxml",
  "/musicxml/library/shenandoah-traditional.musicxml",
  "/musicxml/library/we-wish-you-a-merry-christmas.musicxml",
  "/musicxml/library/joy-to-the-world-handel.musicxml",
  "/musicxml/library/deck-the-halls-traditional.musicxml",
  "/musicxml/library/o-holy-night-adam.musicxml",
  "/musicxml/library/o-come-all-ye-faithful.musicxml",
  "/musicxml/library/dance-of-the-sugar-plum-fairy-tchaikovsky.musicxml",
  "/musicxml/library/hark-the-herald-angels-sing.musicxml",
  "/musicxml/library/waltz-of-the-flowers-tchaikovsky.musicxml",
  "/musicxml/library/hallelujah-chorus-theme-handel.musicxml",
  "/musicxml/library/la-cucaracha-traditional.musicxml",
]);

const SEASONAL_CHALLENGE_TITLES = new Set<string>([
  "greensleeves (what child is this)",
  "amazing grace",
  "silent night (stille nacht)",
  "jingle bells",
  "bella ciao (traditional piano)",
  "bella ciao (concert arrangement)",
  "bella ciao",
  "carol of the bells (shchedryk)",
  "carol of the bells (easy piano)",
  "carol of the bells",
  "twinkle, twinkle, little star (easy piano)",
  "happy birthday to you",
  "aura lee (love me tender melody)",
  "auld lang syne",
  "scarborough fair",
  "danny boy (londonderry air)",
  "house of the rising sun",
  "sakura sakura (cherry blossoms)",
  "resham firiri (nepali folk classic)",
  "korobeiniki (russian folk / tetris theme)",
  "arirang (korean folk song)",
  "shenandoah (rolling river)",
  "we wish you a merry christmas",
  "joy to the world",
  "deck the halls",
  "o holy night (cantique de noël)",
  "o come, all ye faithful (adeste fideles)",
  "dance of the sugar plum fairy (the nutcracker)",
  "hark! the herald angels sing",
  "waltz of the flowers (the nutcracker)",
  "hallelujah chorus (messiah — main theme)",
  "la cucaracha (traditional mexican folk)",
]);

export type ChallengeMatcherCatalog = {
  ids?: Set<string>;
  files?: Set<string>;
  titles?: Set<string>;
};

export function isQualifyingChallengeSession(
  session: PracticeSession,
  extraCatalog?: ChallengeMatcherCatalog
): boolean {
  if (!session || session.sessionCategory === "recovery_drill") return false;
  if (session.completionStatus === "abandoned") return false;
  const score = Number(session.performance?.score ?? 0);
  if (!Number.isFinite(score) || score < 80) return false;

  const id = (session.lesson?.id ?? "").trim().toLowerCase();
  const uid = (session.lesson?.uid ?? "").trim().toLowerCase();
  const normalizedUidId = uid.startsWith("library-") ? uid.slice("library-".length) : uid;
  const title = (session.lesson?.title ?? "").trim().toLowerCase();
  const source = (session.lesson?.source ?? "").trim().toLowerCase();
  const file = (session.lessonFile ?? "").trim().toLowerCase();

  if (source === "seasonal-folk-challenge" || uid.includes("seasonal-folk-challenge")) {
    return true;
  }

  if (
    SEASONAL_CHALLENGE_IDS.has(id) ||
    SEASONAL_CHALLENGE_IDS.has(normalizedUidId) ||
    extraCatalog?.ids?.has(id) ||
    extraCatalog?.ids?.has(normalizedUidId)
  ) {
    return true;
  }

  if (file && (SEASONAL_CHALLENGE_FILES.has(file) || extraCatalog?.files?.has(file))) {
    return true;
  }

  if (title && (SEASONAL_CHALLENGE_TITLES.has(title) || extraCatalog?.titles?.has(title))) {
    return true;
  }

  return false;
}

export function readCreditedChallengeIds(userId?: string | null): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(`${CHALLENGE_CREDITED_PREFIX}:${userId ?? "guest"}`);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

export function writeCreditedChallengeIds(
  userId: string | null | undefined,
  ids: Set<string>
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${CHALLENGE_CREDITED_PREFIX}:${userId ?? "guest"}`,
      JSON.stringify(Array.from(ids).slice(-500))
    );
  } catch {
    // ignore quota errors
  }
}

/**
 * Cross-account leak fix: STORAGE_KEY used to be a flat global key, so any
 * previous user's session history on this browser was visible to whoever signed
 * in next. We now track which user id "owns" the current localStorage contents
 * and wipe it on mismatch (new sign-in, different account, or sign-out).
 *
 * Call `setSessionStorageUserId(user?.id ?? null)` from your auth state listener
 * (wherever you already track sign-in/sign-out — e.g. the AuthProvider /
 * NavbarSwitcher auth effect) as soon as the user's identity is known or changes.
 * Until that's called at least once after page load, reads/writes behave exactly
 * as before (no owner check yet) so this is safe to land incrementally.
 */
function currentOwnerTag(userId: string | null): string {
  return userId ?? "__guest__";
}

export function setSessionStorageUserId(userId: string | null) {
  if (typeof window === "undefined") return;

  try {
    const nextTag = currentOwnerTag(userId);
    const storedTag = localStorage.getItem(OWNER_KEY);

    if (storedTag !== null && storedTag !== nextTag) {
      // Different identity than whoever last wrote here — don't leak their sessions.
      localStorage.removeItem(STORAGE_KEY);
    }
    localStorage.setItem(OWNER_KEY, nextTag);
  } catch {
    // ignore storage access errors
  }
}

export type PracticeSessionCategory =
  | "method_lesson"
  | "music_library"
  | "library_song"
  | "sasr"
  | "recovery_drill"
  | "technique_lesson"
  | "unspecified" 
  | "user_sheet";  


/** Per-event mistakes for Supabase + AI recovery drills (lesson flow). */
export type PracticeMistakeEvent = {
  at: number;
  cursorStep: number;
  expectedMidi: number[];
  playedMidi: number;
  kind: "wrong_pitch" | "timing_or_extra_note";
  measureIndex?: number;
  hand?: "left" | "right";   // NEW
};

export interface PracticeSession {
  id: string;

  startedAt: number;
  endedAt: number;

  durationSec: number;

  lesson: {
    uid: string; // "Method-1A-3"
    id: string; // "3"
    title: string;
    source: string; // "Method-1A"
  };

  performance: {
    attempts: number;
    score: number;
    accuracy?: number;
    correctNotes?: number;
    incorrectNotes?: number;
    totalScoreable?: number;
  };

  /** High-level source for Supabase analytics & AI Review. */
  sessionCategory?: PracticeSessionCategory;
  lessonFile?: string;
  tempoBpm?: number | null;
  completionStatus?: string;
  mistakes?: unknown;
  weakAreas?: string[];
  rhythmInaccuracy?: unknown;
  aiFeedbackSnapshot?: unknown;
  progressMetrics?: Record<string, unknown>;
  mistakeEvents?: PracticeMistakeEvent[];
}

/* Get all sessions */
export function getSessions(): PracticeSession[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PracticeSession =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as PracticeSession).id === "string" &&
        Boolean((item as PracticeSession).lesson) &&
        Boolean((item as PracticeSession).performance)
    );
  } catch {
    return [];
  }
}

/* Clean before save */
function sanitizeSession(session: PracticeSession): PracticeSession {
  const perf: PracticeSession["performance"] = {
    attempts: session.performance.attempts,
    score: session.performance.score,
  };
  if (session.performance.accuracy != null) perf.accuracy = session.performance.accuracy;
  if (session.performance.correctNotes != null)
    perf.correctNotes = session.performance.correctNotes;
  if (session.performance.incorrectNotes != null)
    perf.incorrectNotes = session.performance.incorrectNotes;
  if (session.performance.totalScoreable != null)
    perf.totalScoreable = session.performance.totalScoreable;

  const out: PracticeSession = {
    id: session.id,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    durationSec: session.durationSec,
    lesson: {
      uid: session.lesson.uid,
      id: session.lesson.id,
      title: session.lesson.title,
      source: session.lesson.source,
    },
    performance: perf,
  };

  if (session.sessionCategory) out.sessionCategory = session.sessionCategory;
  if (session.lessonFile) out.lessonFile = session.lessonFile;
  if (session.tempoBpm != null) out.tempoBpm = session.tempoBpm;
  if (session.completionStatus) out.completionStatus = session.completionStatus;
  if (session.mistakes != null) out.mistakes = session.mistakes;
  if (session.weakAreas?.length) out.weakAreas = session.weakAreas;
  if (session.rhythmInaccuracy != null) out.rhythmInaccuracy = session.rhythmInaccuracy;
  if (session.aiFeedbackSnapshot != null) out.aiFeedbackSnapshot = session.aiFeedbackSnapshot;
  if (session.progressMetrics) out.progressMetrics = session.progressMetrics;
  if (session.mistakeEvents?.length) out.mistakeEvents = session.mistakeEvents;

  return out;
}

function stripHeavyFields(s: PracticeSession): PracticeSession {
  const slim: PracticeSession = { ...s };
  delete slim.mistakeEvents;
  delete slim.mistakes;
  delete slim.aiFeedbackSnapshot;
  delete slim.rhythmInaccuracy;
  return slim;
}

function persistSessionsSafely(sessions: PracticeSession[], latest: PracticeSession) {
  if (typeof window === "undefined") return;

  const sorted = [...sessions].sort(
    (a, b) => (a.endedAt || a.startedAt) - (b.endedAt || b.startedAt)
  );
  const capped = sorted.slice(-MAX_LOCAL_SESSIONS);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(capped));
    return;
  } catch {
    // QuotaExceededError or restricted storage — retry with trimmed history
  }

  try {
    const trimmed = capped.slice(-50).map((item, idx, arr) =>
      idx === arr.length - 1 ? item : stripHeavyFields(item)
    );
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    return;
  } catch {
    // Still over quota — store only the trimmed latest session
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([stripHeavyFields(latest)]));
  } catch {
    // Storage completely full/disabled; cloud sync still proceeds
  }
}

async function awardChallengeTicketIfQualifying(session: PracticeSession) {
  try {
    if ((session.performance?.score ?? 0) < 80 || session.sessionCategory === "recovery_drill") {
      return;
    }

    let qualifies = isQualifyingChallengeSession(session);
    if (
      !qualifies &&
      (session.sessionCategory === "library_song" || session.sessionCategory === "music_library")
    ) {
      try {
        const res = await fetch("/api/library-catalog?collection=seasonal-folk-challenge");
        if (res.ok) {
          const json = (await res.json()) as {
            songs?: Array<{ id?: string; title?: string; musicxml_url?: string }>;
          };
          const songs = Array.isArray(json?.songs) ? json.songs : [];
          const extraCatalog: ChallengeMatcherCatalog = {
            ids: new Set(songs.map((s) => (s.id ?? "").trim().toLowerCase()).filter(Boolean)),
            titles: new Set(songs.map((s) => (s.title ?? "").trim().toLowerCase()).filter(Boolean)),
            files: new Set(
              songs.map((s) => (s.musicxml_url ?? "").trim().toLowerCase()).filter(Boolean)
            ),
          };
          qualifies = isQualifyingChallengeSession(session, extraCatalog);
        }
      } catch {
        // fallback to static set
      }
    }

    if (!qualifies) return;

    const { getSupabaseBrowserClient } = await import("@/lib/supabase/browserclient");
    const {
      data: { session: authSession },
    } = await getSupabaseBrowserClient().auth.getSession();
    const userId = authSession?.user?.id ?? null;

    const credited = readCreditedChallengeIds(userId);
    if (credited.has(session.id)) return;

    const { getDailyPracticeGoal, upsertDailyPracticeGoal } = await import(
      "@/utils/userprogress/progressService"
    );
    const goal = await getDailyPracticeGoal(userId);
    credited.add(session.id);
    writeCreditedChallengeIds(userId, credited);
    await upsertDailyPracticeGoal(userId, {
      challengeTickets: goal.challengeTickets + 1,
    });
  } catch {
    // never let challenge ticket accounting break session saving
  }
}

/* Save */
export function saveSession(session: PracticeSession) {
  const sessions = getSessions();

  const clean = sanitizeSession(session);

  sessions.push(clean);

  persistSessionsSafely(sessions, clean);

  if (typeof window !== "undefined") {
    void import("@/lib/practiceSessions/syncToSupabase").then(({ queuePracticeSessionSync }) => {
      queuePracticeSessionSync(clean);
    });
    void import("@/lib/practiceSessions/syncToRecordsApi").then(({ queuePracticeRecordSync }) => {
      queuePracticeRecordSync(clean);
    });
    void awardChallengeTicketIfQualifying(clean);
  }
}

/* Clear (for testing) */
export function clearSessions() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}


