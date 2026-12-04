"use client";

import { useState } from "react";
import { Clock, Mail } from "lucide-react";

type FormState = {
  name: string;
  email: string;
  message: string;
};

const initialState: FormState = {
  name: "",
  email: "",
  message: "",
};

export default function ContactPage() {
  const [form, setForm] = useState<FormState>(initialState);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("sending");
    setErrorMsg("");

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Something went wrong. Please try again.");
      }

      setStatus("sent");
      setForm(initialState);
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  return (
    <div className="bg-[#050507] px-5 sm:px-8 py-24 md:py-32">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-[0.85fr_1.15fr] gap-12 lg:gap-16 items-start text-left">
        {/* Left */}
        <div>
          <p className="font-dm-mono text-[10px] tracking-[0.35em] uppercase text-[#D4AF37] mb-4">
            CONTACT
          </p>
          <h2 className="font-playfair text-4xl sm:text-5xl font-bold text-[#F4EFE6] tracking-tight leading-tight">
            Speak <em className="italic text-[#D4AF37] font-semibold">With Us.</em>
          </h2>
          <p className="font-inter text-sm text-[#8F887D] mt-3 mb-10">
            Questions on lessons, studios, or accounts.
          </p>

          <div className="border-t border-white/[0.06] divide-y divide-white/[0.06]">
            <div className="py-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-white/[0.025] border border-white/[0.08] flex items-center justify-center text-[#D4AF37] shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <p className="font-inter text-sm font-medium text-[#F4EFE6]">
                  hello@keynata.app
                </p>
                <p className="font-inter text-xs text-[#8F887D] mt-0.5">
                  Direct studio inbox
                </p>
              </div>
            </div>

            <div className="py-4 flex items-center gap-4">
              <div className="w-10 h-10 rounded-xl bg-white/[0.025] border border-white/[0.08] flex items-center justify-center text-[#D4AF37] shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <p className="font-inter text-sm font-medium text-[#F4EFE6]">
                  24h Studio Reply
                </p>
                <p className="font-inter text-xs text-[#8F887D] mt-0.5">
                  Answered by our team
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right — Frosted Glass Form */}
        <div className="rounded-2xl bg-white/[0.025] backdrop-blur-xl border border-white/[0.08] hover:border-[#D4AF37]/30 transition-colors duration-300 p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <label
                  htmlFor="contact-name"
                  className="font-dm-mono text-[10px] tracking-[0.2em] uppercase text-[#8F887D]"
                >
                  Name
                </label>
                <input
                  id="contact-name"
                  name="name"
                  type="text"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Your name"
                  required
                  className="rounded-xl bg-white/[0.03] border border-white/[0.08] px-4 py-3 font-inter text-sm text-[#F4EFE6] placeholder:text-[#8F887D]/60 focus:border-[#D4AF37]/60 focus:outline-none transition-colors"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="contact-email"
                  className="font-dm-mono text-[10px] tracking-[0.2em] uppercase text-[#8F887D]"
                >
                  Email
                </label>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  required
                  className="rounded-xl bg-white/[0.03] border border-white/[0.08] px-4 py-3 font-inter text-sm text-[#F4EFE6] placeholder:text-[#8F887D]/60 focus:border-[#D4AF37]/60 focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label
                htmlFor="contact-message"
                className="font-dm-mono text-[10px] tracking-[0.2em] uppercase text-[#8F887D]"
              >
                Message
              </label>
              <textarea
                id="contact-message"
                name="message"
                rows={4}
                value={form.message}
                onChange={handleChange}
                placeholder="How can we help?"
                required
                className="resize-none rounded-xl bg-white/[0.03] border border-white/[0.08] px-4 py-3 font-inter text-sm text-[#F4EFE6] placeholder:text-[#8F887D]/60 focus:border-[#D4AF37]/60 focus:outline-none transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={status === "sending"}
              className="mt-1 w-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#E8C97A] hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed text-[#050507] font-inter text-xs tracking-[0.18em] uppercase font-semibold py-3.5 transition-all duration-200 shadow-[0_0_24px_rgba(212,175,55,0.22)]"
            >
              {status === "sending" ? "Sending..." : "Send Message →"}
            </button>

            {status === "sent" && (
              <p className="font-inter text-xs text-emerald-300 text-center">
                Message received. We&apos;ll reply shortly.
              </p>
            )}
            {status === "error" && (
              <p className="font-inter text-xs text-red-300 text-center">{errorMsg}</p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
