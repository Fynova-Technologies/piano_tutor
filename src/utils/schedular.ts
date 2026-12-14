import { addNotification } from "./notification";

// Messages to rotate through hourly
const PIANO_MESSAGES = [
  "🎹 Time to practice! Open a piano lesson and play for 10 minutes.",
  "🎵 Your fingers miss the keys! Jump into a piano session now.",
  "🎼 Consistency builds mastery — play piano for a few minutes today!",
  "🎹 A quick piano practice session is waiting for you!",
  "🎵 Keep the rhythm going — try a piano lesson right now!",
];

let hourlyIntervalId: ReturnType<typeof setInterval> | null = null;
let dailyTimeoutId: ReturnType<typeof setTimeout> | null = null;
let dailyIntervalId: ReturnType<typeof setInterval> | null = null;

const triggerNotification = () => {
  const msg = PIANO_MESSAGES[Math.floor(Math.random() * PIANO_MESSAGES.length)];
  addNotification(
    {
      kind: "lesson",
      message: msg,
      href: "/method",
      // no dedupeKey, so hourly reminders aren't blocked
    },
    0 // cooldown irrelevant without a dedupeKey, but explicit is fine
  );

  if (
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    new Notification("Piano Practice 🎹", { body: msg });
  }
};

export const stopHourlyNotification = () => {
  if (hourlyIntervalId !== null) {
    clearInterval(hourlyIntervalId);
    hourlyIntervalId = null;
  }
};

export const startHourlyNotification = (): (() => void) => {
  // Prevent duplicate intervals if called multiple times
  if (hourlyIntervalId !== null) return stopHourlyNotification;

  // Fire once immediately, then every hour
  triggerNotification();
  hourlyIntervalId = setInterval(triggerNotification, 60 * 60 * 1000);
  return stopHourlyNotification;
};

export const stopDailyNotification = () => {
  if (dailyTimeoutId !== null) {
    clearTimeout(dailyTimeoutId);
    dailyTimeoutId = null;
  }
  if (dailyIntervalId !== null) {
    clearInterval(dailyIntervalId);
    dailyIntervalId = null;
  }
};

// Schedule daily noon reminder with deduplication and cleanup support
export const startDailyNotification = (): (() => void) => {
  if (dailyTimeoutId !== null || dailyIntervalId !== null) {
    return stopDailyNotification;
  }

  const now = new Date();
  const nextNoon = new Date();
  nextNoon.setHours(12, 0, 0, 0);
  if (now > nextNoon) nextNoon.setDate(nextNoon.getDate() + 1);
  const delay = nextNoon.getTime() - now.getTime();

  dailyTimeoutId = setTimeout(() => {
    dailyTimeoutId = null;
    triggerNotification();
    dailyIntervalId = setInterval(triggerNotification, 24 * 60 * 60 * 1000);
  }, delay);

  return stopDailyNotification;
};