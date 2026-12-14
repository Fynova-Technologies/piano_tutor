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

    const triggerBackgroundPause = () => {
      // Pause/silence ALL background audio immediately when user switches tabs or minimizes browser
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
      triggerBackgroundPause();
    };

    const handlePageHide = () => {
      stopAllGlobalAudio();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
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
