"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";

type Testimonial = {
  initials: string;
  name: string;
  role: string;
  quote: string;
  rating: number;
};

const fallbackTestimonials: Testimonial[] = [
  {
    initials: "SM",
    name: "Sarah M.",
    role: "Product Designer",
    quote: "Real-time feedback caught my wrist tension in week two.",
    rating: 5,
  },
  {
    initials: "RK",
    name: "Robert K.",
    role: "Adult Beginner",
    quote: "Performed Für Elise at my daughter's wedding six months in.",
    rating: 5,
  },
  {
    initials: "AL",
    name: "Aisha L.",
    role: "Music Producer",
    quote: "Went from zero notation to fluid jazz voicings in four months.",
    rating: 5,
  },
];

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function TestimonialsSection() {
  const [testimonials, setTestimonials] = useState<Testimonial[]>(fallbackTestimonials);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const supabase = getSupabaseBrowserClient();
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
                user_name: string;
                category: string | null;
                comment: string;
                rating: number | null;
              }) => ({
                initials: getInitials(row.user_name || "KP"),
                name: row.user_name || "Keynata Pianist",
                role: row.category || "Pianist",
                quote: row.comment,
                rating: Number(row.rating) || 5,
              })
            );

          if (live.length > 0) {
            const merged = [...live, ...fallbackTestimonials].slice(0, 3);
            setTestimonials(merged);
          }
        }
      } catch {
        // Keep clean fallback testimonials
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="bg-[#050507] px-5 sm:px-8 py-24 md:py-32">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-14">
          <p className="font-dm-mono text-[10px] tracking-[0.35em] uppercase text-[#D4AF37] mb-4">
            VOICES
          </p>
          <h2 className="font-playfair text-4xl sm:text-5xl font-bold text-[#F4EFE6] tracking-tight">
            Heard <em className="italic text-[#D4AF37] font-semibold">Worldwide.</em>
          </h2>
          <p className="font-inter text-sm text-[#8F887D] mt-3">
            Real pianists building daily craft.
          </p>
        </div>

        {/* 3-Column Dark-Glass Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          {testimonials.map((t) => (
            <article
              key={`${t.name}-${t.role}`}
              className="bg-white/[0.025] backdrop-blur-xl border border-white/[0.08] hover:border-[#D4AF37]/40 rounded-2xl p-7 flex flex-col justify-between gap-6 transition-colors duration-300"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <span
                    aria-hidden="true"
                    className="font-playfair text-3xl leading-none text-[#D4AF37]/80 select-none"
                  >
                    &ldquo;
                  </span>
                  <div className="flex items-center gap-1" aria-label={`${t.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <svg
                        key={i}
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill={i < t.rating ? "#D4AF37" : "rgba(255,255,255,0.12)"}
                      >
                        <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                      </svg>
                    ))}
                  </div>
                </div>

                <p className="font-inter text-[15px] text-[#F4EFE6] leading-relaxed font-light">
                  {t.quote}
                </p>
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-white/[0.06]">
                <div className="w-9 h-9 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                  <span className="font-dm-mono text-[10px] text-[#E8C97A] tracking-wider">
                    {t.initials}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="font-inter text-sm font-medium text-[#F4EFE6] truncate">
                    {t.name}
                  </p>
                  <p className="font-inter text-xs text-[#8F887D] truncate">{t.role}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
