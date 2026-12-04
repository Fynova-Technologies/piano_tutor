"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

type Testimonial = {
  initials: string;
  name: string;
  role: string;
  quote: string;
  rating: number;
};

const FALLBACK_TESTIMONIALS: Testimonial[] = [
  {
    initials: "SM",
    name: "Sarah M.",
    role: "Graphic Designer, 8 months on Keynata",
    quote:
      "I tried three other apps before Keynata. The difference is the real-time feedback — it caught my rhythm drift in week two. No human teacher ever mentioned it.",
    rating: 5,
  },
  {
    initials: "RK",
    name: "Robert K.",
    role: "Retired Engineer, 14 months on Keynata",
    quote:
      "I'm 54 and always thought it was too late. Keynata proved me completely wrong. I performed Für Elise at my daughter's wedding six months in.",
    rating: 5,
  },
  {
    initials: "AL",
    name: "Aisha L.",
    role: "Music Producer, 6 months on Keynata",
    quote:
      "The Jazz curriculum is exceptional. I went from knowing zero theory to playing smooth standards in 4 months. The guided lessons push you further than you expect.",
    rating: 5,
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function TestimonialsSection() {
  const [testimonials, setTestimonials] = useState<Testimonial[]>(
    FALLBACK_TESTIMONIALS
  );

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        await supabase.auth.getSession();

        const { data, error } = await supabase
          .from("testimonials")
          .select("user_name, category, rating, comment")
          .eq("is_approved", true)
          .order("created_at", { ascending: false })
          .limit(3);

        if (!cancelled && !error && data && data.length > 0) {
          const live = data
            .filter(
              (row: { comment?: string | null; rating?: number | null }) =>
                Boolean(row.comment?.trim()) && (Number(row.rating) || 5) >= 4
            )
            .map(
              (row: {
                user_name: string | null;
                category: string | null;
                comment: string;
                rating: number | null;
              }) => ({
                initials: getInitials(row.user_name || "KP"),
                name: row.user_name || "Keynata Pianist",
                role: row.category || "Keynata Student",
                quote: row.comment,
                rating: Number(row.rating) || 5,
              })
            );

          if (live.length > 0) {
            setTestimonials([...live, ...FALLBACK_TESTIMONIALS].slice(0, 3));
          }
        }
      } catch {
        // Keep clean fallback testimonials for guests or offline states
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="bg-[#0A0A0B] border-t border-white/[0.06] px-6 py-20 md:py-28">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-14">
          <p className="text-[#C9A84C] text-[10px] font-medium tracking-[0.32em] uppercase mb-4">
            STORIES
          </p>
          <h2 className="font-playfair text-4xl sm:text-5xl md:text-[54px] font-bold text-[#F2ECE0] leading-[1.1]">
            Students Who
            <br />
            <em className="italic text-[#C9A84C]">Found Their Sound</em>
          </h2>
        </div>

        {/* Balanced 3-Card Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-7 lg:gap-9 text-left">
          {testimonials.map((t) => (
            <article
              key={`${t.name}-${t.role}`}
              className="bg-[#161310] border border-white/[0.06] rounded-2xl p-8 flex flex-col justify-between gap-6"
            >
              <div className="flex flex-col gap-4">
                <Image src="/quote.svg" alt="" width={14} height={18} />

                <div
                  className="flex my-2 gap-1"
                  aria-label={`${t.rating} out of 5 stars`}
                >
                  {Array.from({ length: 5 }).map((_, i) => (
                    <svg
                      key={i}
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill={i < t.rating ? "#F2ECE0" : "rgba(255,255,255,0.14)"}
                    >
                      <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                    </svg>
                  ))}
                </div>

                <p className="text-[#F4F4F4] text-[15px] font-light text-left leading-relaxed italic">
                  {t.quote}
                </p>
              </div>

              <div className="flex items-center gap-3 pt-5 border-t border-[#F2ECE0]/10">
                <div className="w-9 h-9 rounded-full bg-[#1E1A14] border border-[#C49A3C]/25 flex items-center justify-center shrink-0">
                  <span className="text-[#C9A84C] text-[10px] font-bold tracking-wide">
                    {t.initials}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-[#F2ECE0] text-sm font-medium truncate">
                    {t.name}
                  </p>
                  <p className="text-[#8A7A65] text-xs leading-snug truncate">
                    {t.role}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
