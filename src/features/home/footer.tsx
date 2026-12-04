"use client";

import Image from "next/image";
import Link from "next/link";

const FOOTER_COLUMNS: {
  heading: string;
  items: { label: string; href: string }[];
}[] = [
  {
    heading: "Studio",
    items: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "Method 1A–6E", href: "/method" },
      { label: "Technique", href: "/techniques" },
      { label: "Music Library", href: "/library" },
      { label: "SASR Test", href: "/sasr" },
    ],
  },
  {
    heading: "Experience",
    items: [
      { label: "Video Academy", href: "/videos" },
      { label: "Group Play", href: "/group-play" },
      { label: "Reports", href: "/reports" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    heading: "Company",
    items: [
      { label: "Contact", href: "/contact-us" },
      { label: "Privacy", href: "/privacy-policy" },
      { label: "Terms", href: "/terms-conditions" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="bg-[#040406] text-left border-t border-white/[0.06] px-5 sm:px-8 pt-16 pb-10">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr_1fr] gap-10 pb-12">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="inline-flex items-center gap-2.5 no-underline mb-4">
              <Image
                src="/logo/Logo_no_Bg.svg"
                alt="Keynata"
                width={120}
                height={40}
                className="h-10 w-auto object-contain scale-125"
              />
              <span
                aria-hidden="true"
                className="font-playfair text-base font-semibold tracking-[0.2em] uppercase text-[#F4EFE6]"
              >
                Keynata
              </span>
            </Link>
            <p className="font-inter text-xs text-[#8F887D] max-w-[220px] leading-relaxed">
              Crafted for modern pianists.
            </p>
          </div>

          {/* Real Working Columns */}
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading}>
              <p className="font-dm-mono text-[10px] tracking-[0.28em] uppercase text-[#D4AF37] mb-4">
                {col.heading}
              </p>
              <ul className="flex flex-col gap-2.5 p-0 m-0 list-none">
                {col.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="font-inter text-xs text-[#8F887D] hover:text-[#F4EFE6] transition-colors duration-150 no-underline"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="border-t border-white/[0.06] pt-6 flex items-center justify-between gap-3">
          <p className="font-inter text-[11px] text-[#8F887D]">
            © 2026 Keynata
          </p>
        </div>
      </div>
    </footer>
  );
}
