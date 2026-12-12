"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { initAudioEngine, stopAllGlobalAudio } from "@/lib/audio/audioEngine";
import { useAudioSettingsStore } from "@/store/audioSettingsStore";
import { syncedAccompanimentEngine } from "@/lib/audio/syncedAccompanimentEngine";
import { metronomeService } from "@/lib/audio/metronomeService";
import { countdownSoundService } from "@/lib/audio/countdownSoundService";
import { backgroundMusicService } from "@/lib/audio/backgroundMusicService";
import { teacherVoiceTts } from "@/lib/audio/teacherVoiceTts";
import { usePlaybackStore } from "@/store/playbackStore";

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const prevPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    const dispose = initAudioEngine();
    useAudioSettingsStore.persist.rehydrate();

    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerBackgroundPause = () => {
      // Pause/silence ALL background audio immediately when tab hides or window loses focus
      teacherVoiceTts.stop();
      metronomeService.stop();
      countdownSoundService.stop();
      backgroundMusicService.stop();

      const engineStatus = syncedAccompanimentEngine.getStatus();
      if (engineStatus === "playing") {
        syncedAccompanimentEngine.pause();
        usePlaybackStore.getState().setStatus("paused");
      } else if (engineStatus === "counting_in") {
        syncedAccompanimentEngine.stop();
        usePlaybackStore.getState().stop();
      } else if (usePlaybackStore.getState().isActive()) {
        usePlaybackStore.getState().setStatus("paused");
      }

      window.dispatchEvent(new CustomEvent("keynata:visibility-pause"));
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== "hidden") return;
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
      triggerBackgroundPause();
    };

    const handleWindowBlur = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        blurTimer = null;
        if (document.activeElement?.tagName === "IFRAME") return;
        if (!document.hasFocus()) {
          triggerBackgroundPause();
        }
      }, 220);
    };

    const handleWindowFocus = () => {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
    };

    const handlePageHide = () => {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
      stopAllGlobalAudio();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);

    return () => {
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);
      dispose();
    };
  }, []);

  // Route-change kill switch: stop every active player, metronome, TTS, or Transport on navigation
  useEffect(() => {
    if (prevPathnameRef.current !== null && prevPathnameRef.current !== pathname) {
      stopAllGlobalAudio();
    }
    prevPathnameRef.current = pathname;
  }, [pathname]);

  return <>{children}</>;
}
