"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";

const NAV_LINKS = [
  { label: "HOW IT WORKS", href: "/#how-it-works" },
  { label: "FEATURES", href: "/#features" },
  { label: "PRICING", href: "/#pricing" },
  { label: "FAQS", href: "/#faqs" },
  { label: "VIDEOS", href: "/videos" },
];

export default function UnauthUserNavbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <nav className="sticky top-0 z-50 bg-[#0A0A0B]/95 backdrop-blur-md border-b border-white/[0.06]">
      <div className="max-w-[1320px] mx-auto px-6 sm:px-10 h-[72px] flex items-center justify-between gap-6">
        {/* Keynata Logo (left) */}
        <div className="flex-1 flex items-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 no-underline shrink-0 group"
            onClick={() => setMenuOpen(false)}
          >
            <span className="relative w-7 h-7 overflow-hidden shrink-0 flex items-center justify-center">
              <Image
                src="/logo/Logo_no_Bg.svg"
                alt=""
                width={56}
                height={56}
                priority
                className="w-12 h-12 max-w-none object-contain scale-110 transition-transform duration-200 group-hover:scale-125"
              />
            </span>
            <span className="font-playfair text-[22px] font-bold tracking-tight leading-none">
              <span className="text-[#F2ECE0]">Key</span>
              <span className="text-[#D4AF37]">nata</span>
            </span>
          </Link>
        </div>

        {/* Center Navigation Links (desktop) */}
        <div className="hidden md:flex items-center gap-8 lg:gap-10">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#C9C1B2] hover:text-[#F2ECE0] transition-colors duration-200 whitespace-nowrap no-underline"
            >
              {link.label}
            </Link>
          ))}
        </div>

        {/* Gold Pill Login Button (right, desktop) */}
        <div className="flex-1 hidden md:flex justify-end">
          <Link
            href="/login"
            className="bg-[#D4AF37] hover:bg-[#E0BE4A] text-[#151517] text-[11px] font-semibold tracking-[0.2em] uppercase rounded-full px-6 py-2.5 transition-colors duration-200 no-underline"
          >
            LOGIN
          </Link>
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          className="md:hidden flex flex-col justify-center items-center w-9 h-9 rounded-full border border-white/10 bg-white/[0.03] gap-[4.5px]"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          <span
            className={`block w-4 h-px bg-[#F2ECE0] transition-transform duration-200 origin-center ${
              menuOpen ? "translate-y-[5.5px] rotate-45" : ""
            }`}
          />
          <span
            className={`block w-4 h-px bg-[#F2ECE0] transition-opacity duration-200 ${
              menuOpen ? "opacity-0" : ""
            }`}
          />
          <span
            className={`block w-4 h-px bg-[#F2ECE0] transition-transform duration-200 origin-center ${
              menuOpen ? "-translate-y-[5.5px] -rotate-45" : ""
            }`}
          />
        </button>
      </div>

      {/* Mobile Drawer */}
      <div
        className={`md:hidden overflow-hidden transition-all duration-300 ease-out bg-[#0A0A0B] border-b border-white/[0.08] ${
          menuOpen ? "max-h-96 opacity-100" : "max-h-0 opacity-0 pointer-events-none border-b-0"
        }`}
      >
        <div className="px-6 py-5 flex flex-col gap-4">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="text-xs font-medium tracking-[0.2em] uppercase text-[#C9C1B2] hover:text-[#F2ECE0] py-1 transition-colors no-underline"
            >
              {link.label}
            </Link>
          ))}
          <Link
            href="/login"
            onClick={() => setMenuOpen(false)}
            className="mt-2 bg-[#D4AF37] hover:bg-[#E0BE4A] text-[#151517] text-xs font-semibold tracking-[0.2em] uppercase rounded-full px-6 py-3 text-center transition-colors no-underline"
          >
            LOGIN
          </Link>
        </div>
      </div>
    </nav>
  );
}
