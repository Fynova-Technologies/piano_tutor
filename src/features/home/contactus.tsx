"use client";

import { useState } from "react";

type FormState = {
  name: string;
  email: string;
  message: string;
};

const INITIAL_STATE: FormState = {
  name: "",
  email: "",
  message: "",
};

const CONTACT_POINTS = [
  {
    title: "Email us",
    text: "hello@keynata.app",
    highlight: true,
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </svg>
    ),
  },
  {
    title: "We reply within 24 hours",
    text: "Every message is read by our team.",
    highlight: false,
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
  },
  {
    title: "Studios and schools",
    text: "Ask about the Concerto plan for teams.",
    highlight: false,
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 10l9-6 9 6" />
        <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" />
        <path d="M3 20h18" />
      </svg>
    ),
  },
];

export default function ContactPage() {
  const [form, setForm] = useState<FormState>(INITIAL_STATE);
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    "idle"
  );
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
        throw new Error(
          data.error || "Something went wrong. Please try again."
        );
      }

      setStatus("sent");
      setForm(INITIAL_STATE);
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  return (
    <div className="bg-[#0A0A0B] border-t border-white/[0.06] px-6 py-20 md:px-8 md:py-28">
      <div className="mx-auto max-w-5xl">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-12">
          {/* Left Column */}
          <div className="flex flex-col text-left">
            <div className="mb-6 flex items-center gap-3">
              <div className="h-px w-8 bg-[#C49A3C]" />
              <span className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#C49A3C]">
                CONTACT US
              </span>
            </div>

            <h2 className="font-playfair text-4xl sm:text-5xl font-bold leading-[1.08] tracking-tight text-[#F2ECE0]">
              We&apos;d love to
              <br />
              <em className="font-semibold italic text-[#D4AF37]">
                hear from you
              </em>
            </h2>

            <p className="mt-6 max-w-sm text-sm leading-relaxed text-[#B9B9B9]">
              Questions about lessons, plans, or your account? Send us a note
              and a real person will reply.
            </p>

            <ul className="mt-8 border-t border-white/[0.06] p-0 list-none">
              {CONTACT_POINTS.map((point) => (
                <li
                  key={point.title}
                  className="flex items-center gap-4 border-b border-white/[0.06] py-4"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#11100E] text-[#D4AF37]">
                    <span className="block h-4 w-4">{point.icon}</span>
                  </div>
                  <div>
                    <p className="text-[13px] font-medium text-[#F2ECE0]">
                      {point.title}
                    </p>
                    <p
                      className={`mt-0.5 text-xs ${
                        point.highlight ? "text-[#D4AF37]" : "text-[#8E887E]"
                      }`}
                    >
                      {point.text}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Right Column — Contact Form Card */}
          <div className="rounded-2xl border text-left border-white/[0.08] bg-[#11100E] p-8 md:p-9">
            <h3 className="font-playfair text-xl font-bold text-[#F2ECE0]">
              Send us a message
            </h3>
            <p className="mt-1.5 text-xs text-[#7A746C]">
              Fill in the form and we&apos;ll get back to you by email.
            </p>

            <form onSubmit={handleSubmit} className="mt-7 flex flex-col gap-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  label="Your name"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Full name"
                  required
                />
                <Field
                  label="Email"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="name@example.com"
                  required
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="contact-message"
                  className="text-[11px] text-[#9A948B]"
                >
                  Message
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  value={form.message}
                  onChange={handleChange}
                  required
                  rows={4}
                  placeholder="How can we help?"
                  className="resize-none rounded-xl border border-white/[0.08] bg-[#0A0A0B] px-4 py-3 text-sm text-[#F2ECE0] transition-colors placeholder:text-[#5E5951] focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={status === "sending"}
                className="mt-1 w-full rounded-full bg-[#D4AF37] hover:bg-[#C49A3C] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#151517] transition-colors disabled:cursor-not-allowed disabled:opacity-60"
              >
                {status === "sending" ? "Sending..." : "SEND MESSAGE"}
              </button>

              {status === "sent" && (
                <p className="text-center text-xs text-emerald-400">
                  Message sent. We&apos;ll get back to you soon.
                </p>
              )}
              {status === "error" && (
                <p className="text-center text-xs text-red-400">{errorMsg}</p>
              )}
              {status !== "sent" && status !== "error" && (
                <p className="text-center text-[11px] text-[#6A645B]">
                  We only use your email to reply to you.
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  name,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={`contact-${name}`} className="text-[11px] text-[#9A948B]">
        {label}
      </label>
      <input
        id={`contact-${name}`}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        className="rounded-xl border border-white/[0.08] bg-[#0A0A0B] px-4 py-3 text-sm text-[#F2ECE0] transition-colors placeholder:text-[#5E5951] focus:border-[#D4AF37] focus:outline-none"
      />
    </div>
  );
}
