'use client';
import { useEffect } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/browserclient';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { getMergedPracticeSessions } from '@/lib/practiceSessions/merge';
import { aggregateHandInsights } from '@/lib/practiceSessions/handinsights';
import { cleanOldNotifications, addNotification, setNotificationUser } from '@/utils/notification';
import { buildNotification, type NotifContext } from '@/utils/tailorednotification';

function ymdLocal(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function computeLocalStreak(endedAts: number[]): number {
  if (endedAts.length === 0) return 0;
  const daySet = new Set(endedAts.map((ts) => ymdLocal(ts)));
  const today = ymdLocal(Date.now());
  const yestDate = new Date();
  yestDate.setDate(yestDate.getDate() - 1);
  const yesterday = ymdLocal(yestDate.getTime());

  const anchor = daySet.has(today) ? today : daySet.has(yesterday) ? yesterday : null;
  if (!anchor) return 0;

  let streak = 0;
  const cursor = new Date(`${anchor}T12:00:00`);
  while (daySet.has(ymdLocal(cursor.getTime()))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

async function fetchNotifContext(): Promise<NotifContext> {
  const sessions = await getMergedPracticeSessions();
  const timestamps = sessions
    .map((s) => s.endedAt || s.startedAt)
    .filter((ts): ts is number => typeof ts === 'number' && Number.isFinite(ts) && ts > 0)
    .sort((a, b) => b - a);

  const lastPracticedAt = timestamps[0] ?? null;
  const streak = computeLocalStreak(timestamps);
  const handInsights = aggregateHandInsights(sessions);
  const weakHand = handInsights.status === 'weaker_hand' ? handInsights.weakerHand : null;

  return { streak, lastPracticedAt, nextLesson: null, weakHand, pendingAssignments: [] };
}

export function useNotificationEngine() {
  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabaseBrowserClient();

    const run = async (explicitUser?: { id: string; user_metadata?: Record<string, unknown> } | null) => {
      try {
        let user = explicitUser;
        if (user === undefined) {
          const { data } = await supabase.auth.getSession();
          user = data.session?.user ?? null;
        }

        setNotificationUser(user?.id ?? null);
        cleanOldNotifications();
        if (!user) return;

        const ctx = await fetchNotifContext();
        if (cancelled) return;

        const fullName = typeof user.user_metadata?.full_name === 'string'
          ? user.user_metadata.full_name
          : undefined;
        const n = buildNotification({
          ...ctx,
          firstName: fullName?.split(' ')[0],
        });
        if (n && addNotification(n)) {
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            new Notification('Keynata', { body: n.message });
          }
        }
      } catch (e) {
        console.log('Notification engine error:', e);
      }
    };

    void run();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (cancelled) return;
      const nextUser = session?.user ?? null;
      setNotificationUser(nextUser?.id ?? null);
      cleanOldNotifications();
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        void run(nextUser);
      }
    });

    const id = setInterval(() => {
      void run();
    }, 60 * 60 * 1000);

    return () => {
      cancelled = true;
      clearInterval(id);
      subscription.unsubscribe();
    };
  }, []);
}