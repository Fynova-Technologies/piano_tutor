"use client";

import Image from "next/image";
import Link from "next/link";

const FOOTER_COLUMNS: {
  heading: string;
  items: { label: string; href: string }[];
}[] = [
  {
    heading: "PRODUCT",
    items: [
      { label: "Method", href: "/method" },
      { label: "Techniques", href: "/techniques" },
      { label: "Music Library", href: "/library" },
      { label: "Videos", href: "/videos" },
      { label: "Group Play", href: "/group-play" },
    ],
  },
  {
    heading: "PLATFORM",
    items: [
      { label: "Dashboard", href: "/dashboard" },
      { label: "SASR Assessment", href: "/sasr" },
      { label: "Progress Reports", href: "/reports" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    heading: "COMPANY",
    items: [
      { label: "Contact", href: "/contact-us" },
      { label: "Privacy", href: "/privacy-policy" },
      { label: "Terms", href: "/terms-conditions" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="bg-[#0F0D0B] text-left border-t border-white/[0.08] px-6 sm:px-10 pt-14 pb-8">
      <div className="max-w-6xl mx-auto">
        {/* Top Row */}
        <div className="grid grid-cols-2 md:grid-cols-[1.5fr_1fr_1fr_1fr] gap-10 mb-12">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <Link
              href="/"
              className="inline-flex items-center gap-2 no-underline mb-4"
            >
              <span className="relative w-7 h-7 overflow-hidden shrink-0 flex items-center justify-center">
                <Image
                  src="/logo/Logo_no_Bg.svg"
                  alt=""
                  width={56}
                  height={56}
                  className="w-12 h-12 max-w-none object-contain scale-110"
                />
              </span>
              <span className="font-playfair text-[22px] font-bold tracking-tight leading-none">
                <span className="text-[#F2ECE0]">Key</span>
                <span className="text-[#D4AF37]">nata</span>
              </span>
            </Link>
            <p className="text-[#9E978D] text-xs sm:text-[13px] font-light leading-relaxed max-w-[240px]">
              The most thoughtfully designed piano learning platform for the
              modern era.
            </p>
          </div>

          {/* Link Columns */}
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.heading}>
              <p className="text-[#C49A3C] text-[10px] tracking-[0.25em] uppercase font-medium mb-4">
                {col.heading}
              </p>
              <ul className="flex list-none p-0 m-0 flex-col gap-2.5">
                {col.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-[#E6E0D4] no-underline text-xs font-light hover:text-[#D4AF37] transition-colors duration-150"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Row */}
        <div className="border-t border-white/[0.08] pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-[#8E887E] text-[11px]">
            © 2026 Keynata. All rights reserved.
          </p>

          <div className="flex items-center gap-6">
            <Link
              href="/privacy-policy"
              className="text-[#8E887E] hover:text-[#D4AF37] text-[11px] no-underline transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms-conditions"
              className="text-[#8E887E] hover:text-[#D4AF37] text-[11px] no-underline transition-colors"
            >
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
