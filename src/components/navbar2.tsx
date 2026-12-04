"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";

const NAV_LINKS = [
  { label: "Repertoire", href: "/#repertoire" },
  { label: "Craft", href: "/#craft" },
  { label: "Videos", href: "/videos" },
  { label: "Pricing", href: "/#pricing" },
  { label: "FAQ", href: "/#faqs" },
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
    <nav className="sticky top-0 z-50 bg-[#050507]/75 backdrop-blur-xl border-b border-white/[0.06]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
        {/* Compact Brand Mark */}
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 no-underline shrink-0 group"
          onClick={() => setMenuOpen(false)}
        >
          <Image
            src="/logo/Logo_no_Bg.svg"
            alt="Keynata"
            width={116}
            height={38}
            priority
            className="h-9 w-auto object-contain scale-125 transition-transform duration-300 group-hover:scale-[1.32]"
          />
          <span
            aria-hidden="true"
            className="font-playfair text-base font-semibold tracking-[0.2em] uppercase text-[#F4EFE6]"
          >
            Keynata
          </span>
        </Link>

        {/* Minimal Desktop Navigation */}
        <div className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="font-inter text-[11px] tracking-[0.2em] uppercase text-[#8F887D] hover:text-[#F4EFE6] transition-colors duration-200 no-underline"
            >
              {link.label}
            </Link>
          ))}
        </div>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          <Link
            href="/login"
            className="font-inter text-[11px] tracking-[0.18em] uppercase text-[#F4EFE6]/85 hover:text-[#E8C97A] px-3.5 py-2 transition-colors duration-200 no-underline"
          >
            Login
          </Link>
          <Link
            href="/dashboard"
            className="font-inter text-[11px] tracking-[0.18em] uppercase font-semibold bg-gradient-to-r from-[#D4AF37] to-[#E8C97A] text-[#050507] rounded-full px-5 py-2.5 hover:brightness-110 transition-all duration-200 shadow-[0_0_24px_rgba(212,175,55,0.28)] no-underline"
          >
            Start Free
          </Link>
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          className="md:hidden flex flex-col justify-center items-center w-9 h-9 rounded-full border border-white/[0.08] bg-white/[0.03] gap-[4.5px]"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          <span
            className={`block w-4 h-px bg-[#F4EFE6] transition-transform duration-200 origin-center ${
              menuOpen ? "translate-y-[5.5px] rotate-45" : ""
            }`}
          />
          <span
            className={`block w-4 h-px bg-[#F4EFE6] transition-opacity duration-200 ${
              menuOpen ? "opacity-0" : ""
            }`}
          />
          <span
            className={`block w-4 h-px bg-[#F4EFE6] transition-transform duration-200 origin-center ${
              menuOpen ? "-translate-y-[5.5px] -rotate-45" : ""
            }`}
          />
        </button>
      </div>

      {/* Animated Mobile Drawer */}
      <div
        className={`md:hidden overflow-hidden transition-all duration-300 ease-out bg-[#050507]/95 backdrop-blur-2xl border-b border-white/[0.06] ${
          menuOpen ? "max-h-96 opacity-100" : "max-h-0 opacity-0 pointer-events-none border-b-0"
        }`}
      >
        <div className="px-6 py-5 flex flex-col gap-4">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMenuOpen(false)}
              className="font-inter text-xs tracking-[0.22em] uppercase text-[#8F887D] hover:text-[#F4EFE6] py-1 transition-colors no-underline"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-3 mt-1 border-t border-white/[0.06] flex items-center gap-3">
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="flex-1 text-center font-inter text-[11px] tracking-[0.18em] uppercase text-[#F4EFE6] border border-white/[0.12] rounded-full py-2.5 hover:border-[#D4AF37]/50 transition-colors no-underline"
            >
              Login
            </Link>
            <Link
              href="/dashboard"
              onClick={() => setMenuOpen(false)}
              className="flex-1 text-center font-inter text-[11px] tracking-[0.18em] uppercase font-semibold bg-gradient-to-r from-[#D4AF37] to-[#E8C97A] text-[#050507] rounded-full py-2.5 no-underline"
            >
              Start Free
            </Link>
          </div>
        </div>
      </div>
    </nav>
  );
}
