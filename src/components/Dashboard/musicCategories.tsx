"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ProgressCircle from "@/components/progressCircle";
import { useLessons } from "@/utils/userprogress/lessonprogress";
import { useTechniques } from "@/utils/userprogress/techniqueContext";
import { useRecentLessons } from "@/utils/userprogress/userrecentpost";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { getSessions } from "@/datastore/sessionstorage";
import { sasrDataStore } from "@/datastore/sasrdatastore";

const supabase = getSupabaseBrowserClient();

export default function MusicCategories() {
  const router = useRouter();
  const radius = 45;
  const stroke = 10;
  const normalizedRadius = radius - stroke / 2;

  const lessons = useLessons();
  const getMethodOverallProgress = lessons?.getOverallProgress ?? (() => 0);
  const methodProgress = getMethodOverallProgress();

  const techniques = useTechniques();
  const getTechniquesOverallProgress = techniques?.getOverallProgress ?? (() => 0);
  const techniqueProgress = getTechniquesOverallProgress();

  const actualRadius = normalizedRadius * 1.5;
  const circumference = 2 * Math.PI * actualRadius;
  const methodOffset = circumference - (methodProgress / 100) * circumference;
  const techniqueOffset = circumference - (techniqueProgress / 100) * circumference;

  const { recentLessons } = useRecentLessons();
  const [sasrHighScore, setSasrHighScore] = useState(0);

  const buildLessonHref = (lesson: {
    lesson_id: string;
    lesson_title: string;
    file: string | null;
    unit_id: string;
    fkid: string;
    source: string;
    category?: "method_lesson" | "technique_lesson" | null;
  }) => {
    const params = new URLSearchParams({
      id: lesson.fkid,
      title: lesson.lesson_title,
      file: lesson.file ?? "",
      unitId: lesson.unit_id,
      source: lesson.source,
      lessonid: lesson.lesson_id,
      fkid: lesson.fkid,
      category: lesson.category ?? "method_lesson",
    });
    return `/lessons?${params.toString()}`;
  };

  const handleResumeAt = (index: number) => (e: React.MouseEvent) => {
    e.stopPropagation();
    const lesson = recentLessons?.[index];
    if (!lesson) {
      router.push("/library");
      return;
    }
    router.push(buildLessonHref(lesson));
  };

  useEffect(() => {
    let active = true;

    async function getLocalSasrHighScore(): Promise<number> {
      const localSessions = getSessions().filter(
        (s) => s.sessionCategory === "sasr" || s.lesson?.source?.toUpperCase() === "SASR"
      );
      const sessionBest = localSessions.reduce(
        (best, s) => Math.max(best, Number(s.performance?.score ?? 0) || 0),
        0
      );
      try {
        const stats = await sasrDataStore.getOverallStatistics();
        return Math.max(sessionBest, Number(stats?.highScore ?? 0) || 0);
      } catch {
        return sessionBest;
      }
    }

    async function loadHighScore() {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (sessionError || !user?.id) {
        const localHigh = await getLocalSasrHighScore();
        if (active) setSasrHighScore(localHigh);
        return;
      }

      const { data, error } = await supabase
        .from("user_sasr_level_progress")
        .select("high_points")
        .eq("user_id", user.id);

      if (error) return;

      if (active && data && data.length > 0) {
        setSasrHighScore(
          Math.max(...data.map((row: { high_points: number }) => row.high_points))
        );
      } else if (active) {
        const localHigh = await getLocalSasrHighScore();
        if (localHigh > 0) setSasrHighScore(localHigh);
      }
    }

    void loadHighScore();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      {/* ===== ROW 1 ===== */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
        {/* Music Library Card */}
        <div
          onClick={() => router.push("/library")}
          className="min-w-0 bg-[#FEFEFE] rounded-2xl w-full hover:bg-[#f2e6c1] hover:rounded-3xl p-6 hover:inset-10 hover:shadow-[0_5px_10px_0px_#505050] transition duration-300 cursor-pointer group hover:scale-[1.03] min-h-[140px]"
        >
          <div className="relative flex flex-col items-center sm:items-stretch sm:flex-row gap-4 sm:gap-0">
            <div className="relative flex items-center justify-center sm:justify-start overflow-hidden w-full min-w-0 sm:flex-1 z-10 rounded-3xl">
              <div className="relative z-10 shrink-0 self-stretch w-[140px] md:w-[200px] bg-[#FEFEFE] group-hover:bg-[#f2e6c1] transition duration-300 flex flex-col items-center sm:items-start justify-center text-center sm:text-left ml-0 lg:ml-8 xl:ml-16">
                <h3 className="primary-color-text text-3xl xl:text-[36px] font-bold p-0 m-0">
                  Music
                </h3>
                <h3 className="text-3xl xl:text-[36px] font-bold bg-gradient-to-r from-[#5f4f19] to-[#aa8c2c] bg-clip-text text-transparent p-0 m-0">
                  Library
                </h3>
              </div>

              <div className="relative hidden sm:block w-0 self-stretch shrink-0">
                <div className="absolute top-1/2 -translate-y-1/2 -left-[164px]">
                  <div className="group-hover:translate-x-6 transition-transform duration-1000 ease-in-out">
                    <div className="relative w-[300px] h-[200px]">
                      <Image
                        src="/gifs/vinyl.gif"
                        alt="Vinyl GIF"
                        fill
                        className="object-cover bg-transparent"
                      />
                      <div className="absolute inset-0 bg-white opacity-30 pointer-events-none" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center space-y-2 sm:space-y-4 p-2 sm:p-6 flex-shrink-0 self-center sm:ml-auto">
              <div className="flex items-center justify-center gap-2">
                <div
                  onClick={handleResumeAt(0)}
                  className="cursor-pointer hover:border-2 hover:border-[#D4AF37] hover:rounded-2xl"
                >
                  <Image
                    src="/gifs/piano.png"
                    alt="Piano"
                    width={100}
                    height={100}
                    className="w-10 h-14 rounded-2xl object-cover"
                  />
                </div>
                <div
                  onClick={handleResumeAt(1)}
                  className="cursor-pointer hover:border-2 hover:border-[#D4AF37] hover:rounded-2xl"
                >
                  <Image
                    src="/gifs/manpiano.jpg"
                    alt="Man Piano"
                    width={100}
                    height={100}
                    className="w-10 h-14 rounded-2xl object-cover"
                  />
                </div>
              </div>
              <span className="text-[#151517] text-sm sm:text-[16px]">
                Recent Music
              </span>
            </div>
          </div>
        </div>

        {/* Sight Reading Card */}
        <div
          onClick={() => router.push("/sasr")}
          className="min-w-0 bg-[#FEFEFE] rounded-2xl w-full hover:bg-[#f2e6c1] hover:rounded-3xl p-6 hover:inset-10 hover:shadow-[0_5px_10px_0px_#505050] transition duration-300 cursor-pointer group hover:scale-[1.03] min-h-[140px]"
        >
          <div className="relative flex flex-col items-center sm:items-stretch sm:flex-row gap-4 sm:gap-0">
            <div className="relative flex items-center justify-center sm:justify-start overflow-hidden w-full min-w-0 sm:flex-1 z-10 rounded-3xl">
              <div className="relative z-10 shrink-0 self-stretch w-[140px] md:w-[200px] bg-[#FEFEFE] group-hover:bg-[#f2e6c1] transition duration-300 flex flex-col items-center sm:items-start justify-center text-center sm:text-left ml-0 lg:ml-8 xl:ml-16">
                <h3 className="primary-color-text text-3xl xl:text-[36px] font-bold p-0 m-0">
                  Sight
                </h3>
                <h3 className="text-3xl xl:text-[36px] font-bold bg-gradient-to-r from-[#5f4f19] to-[#aa8c2c] bg-clip-text text-transparent p-0 m-0">
                  Reading
                </h3>
              </div>

              <div className="relative hidden sm:block w-0 self-stretch shrink-0">
                <div className="absolute top-1/2 -translate-y-1/2 -left-[34px]">
                  <div className="group-hover:translate-x-6 transition-transform duration-1000 ease-in-out">
                    <div className="relative w-[130px] h-[130px]">
                      <Image src="/gifs/Vector.svg" alt="Vector" width={130} height={130} />
                      <div className="absolute inset-0 bg-white opacity-30 pointer-events-none" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center p-4 sm:p-6 rounded-2xl shadow-[0_5px_10px_0px_#505050] bg-[#FEFEFE] flex-shrink-0 self-center w-fit">
              <div className="flex flex-col items-center gap-1 sm:gap-2 w-full">
                <div className="flex gap-2 sm:gap-4 items-center">
                  <Image
                    src="/Frame.svg"
                    alt="Frame"
                    width={10}
                    height={10}
                    className="w-7 h-6 sm:w-10 sm:h-9 rounded-2xl object-cover"
                  />
                  <span className="text-[#151517] text-2xl sm:text-4xl font-bold">
                    {sasrHighScore}
                  </span>
                </div>
                <span className="text-[#151517] text-sm sm:text-xl w-full text-center whitespace-nowrap">
                  High Score
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===== ROW 2 ===== */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 mt-4">
        {/* Method Lessons Card */}
        <div
          onClick={() => router.push("/method")}
          className="min-w-0 bg-[#FEFEFE] rounded-2xl w-full hover:bg-[#f2e6c1] hover:rounded-3xl p-6 hover:inset-10 hover:shadow-[0_5px_10px_0px_#505050] transition duration-300 cursor-pointer group hover:scale-[1.03]"
        >
          <div className="relative flex flex-col items-center sm:items-stretch sm:flex-row gap-4 sm:gap-0">
            <div className="relative flex items-center justify-center sm:justify-start overflow-hidden w-full min-w-0 sm:flex-1 z-10 rounded-3xl">
              <div className="relative z-10 shrink-0 self-stretch w-[140px] md:w-[200px] bg-[#FEFEFE] group-hover:bg-[#f2e6c1] transition duration-300 flex flex-col items-center sm:items-start justify-center text-center sm:text-left ml-0 lg:ml-8 xl:ml-16">
                <h3 className="text-2xl sm:text-4xl font-bold primary-color-text p-0 m-0">
                  Method
                </h3>
                <h3 className="text-2xl sm:text-4xl font-bold bg-gradient-to-r from-[#5f4f19] to-[#aa8c2c] bg-clip-text text-transparent mb-2 p-0 m-0">
                  Lessons
                </h3>
              </div>

              <div className="relative hidden sm:block w-0 self-stretch shrink-0">
                <div className="absolute top-1/2 -translate-y-1/2 -left-[110px]">
                  <div className="group-hover:translate-x-24 transition-transform duration-1000 ease-in-out">
                    <Image
                      src="/assets/bro.svg"
                      alt="Bro"
                      width={300}
                      height={200}
                      className="max-w-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center sm:ml-auto space-y-4 p-2 sm:p-6 flex-shrink-0 self-center">
              <div className="flex items-center gap-2 rounded-full scale-75 sm:scale-100 origin-center">
                <div className="flex items-center justify-center">
                  <svg height={radius * 3} width={radius * 3} className="transform -rotate-90">
                    <ProgressCircle
                      normalizedRadius={normalizedRadius * 1.5}
                      radius={radius}
                      fillcolor="transparent"
                    />
                    <circle
                      stroke="#D4AF37"
                      fill="transparent"
                      strokeWidth="12"
                      strokeDasharray={circumference}
                      strokeDashoffset={methodOffset}
                      strokeLinecap="round"
                      r={normalizedRadius * 1.5}
                      cx={radius * 1.5}
                      cy={radius * 1.5}
                      className="transition-all duration-300"
                    />
                  </svg>
                  <div className="absolute">
                    <div className="flex flex-col space-y-2 items-center">
                      <span className="text-[#535356] text-[12px] font-medium">
                        Completed
                      </span>
                      <span className="text-[#272728] text-[16px] font-medium">
                        {methodProgress}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Technique Lessons Card */}
        <div
          onClick={() => router.push("/techniques")}
          className="min-w-0 bg-[#FEFEFE] rounded-2xl w-full hover:bg-[#f2e6c1] hover:rounded-3xl p-6 hover:inset-10 hover:shadow-[0_5px_10px_0px_#505050] transition duration-300 cursor-pointer group hover:scale-[1.03]"
        >
          <div className="relative flex flex-col items-center sm:items-stretch sm:flex-row gap-4">
            <div className="relative flex items-center justify-center sm:justify-start overflow-hidden w-full min-w-0 sm:flex-1 z-10 rounded-3xl">
              <div className="bg-[#FEFEFE] group-hover:bg-[#f2e6c1] transition duration-300 flex flex-col items-center sm:items-start justify-center text-center sm:text-left z-10 shrink-0 ml-0 lg:ml-8 xl:ml-10">
                <h3 className="text-2xl sm:text-[36px] font-bold primary-color-text p-0 m-0">
                  Technique
                </h3>
                <h3 className="font-bold bg-gradient-to-r from-[#5f4f19] to-[#aa8c2c] bg-clip-text text-2xl sm:text-[36px] text-transparent mb-2 p-0 m-0">
                  Lessons
                </h3>
              </div>
            </div>

            <div className="flex flex-col items-center sm:ml-auto space-y-4 p-2 sm:p-6 flex-shrink-0 self-center">
              <div className="flex items-center gap-2 rounded-full scale-75 sm:scale-100 origin-center">
                <div className="flex items-center justify-center">
                  <svg height={radius * 3} width={radius * 3} className="transform -rotate-90">
                    <ProgressCircle
                      normalizedRadius={normalizedRadius * 1.5}
                      radius={radius}
                      fillcolor="transparent"
                    />
                    <circle
                      stroke="#D4AF37"
                      fill="transparent"
                      strokeWidth="12"
                      strokeDasharray={circumference}
                      strokeDashoffset={techniqueOffset}
                      strokeLinecap="round"
                      r={normalizedRadius * 1.5}
                      cx={radius * 1.5}
                      cy={radius * 1.5}
                      className="transition-all duration-300"
                    />
                  </svg>
                  <div className="absolute">
                    <div className="flex flex-col space-y-2 items-center">
                      <span className="text-[#535356] text-[12px] font-medium">
                        Completed
                      </span>
                      <span className="text-[#272728] text-[16px] font-medium">
                        {techniqueProgress}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
