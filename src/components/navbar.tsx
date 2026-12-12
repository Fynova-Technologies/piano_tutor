"use client";

import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import UserPopup from "@/features/components/userpopup";
import NotificationPopup from "@/features/components/notification";
import { getUnreadCount } from "@/utils/notification";
import { useNotificationEngine } from "@/hooks/usenotificationsengine";

const PRIMARY_NAV_ITEMS = [
  { name: "Dashboard", href: "/dashboard" },
  { name: "Library", href: "/library" },
  { name: "Methods", href: "/method" },
  { name: "Techniques", href: "/techniques" },
  { name: "SASR", href: "/sasr" },
  { name: "Reports", href: "/reports" },
];

const EXTRA_NAV_ITEMS = [
  { name: "Videos", href: "/videos" },
  { name: "Group Play", href: "/group-play" },
];

const ALL_NAV_ITEMS = [...PRIMARY_NAV_ITEMS, ...EXTRA_NAV_ITEMS];

export default function Navbar() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [userLoggedIn, setUserLoggedIn] = useState(false);
  const [userPopupOpen, setUserPopupOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [hasNotifications, setHasNotifications] = useState(false);

  useNotificationEngine();

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }: { data: { session: unknown } }) => {
        if (mounted) {
          setUserLoggedIn(Boolean(data?.session));
        }
      })
      .catch(() => {
        if (mounted) setUserLoggedIn(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event: unknown, session: unknown) => {
      if (mounted) {
        setUserLoggedIn(Boolean(session));
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const syncUnread = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      setHasNotifications(getUnreadCount() > 0);
    };
    syncUnread();
    const interval = setInterval(syncUnread, 5000);
    document.addEventListener("visibilitychange", syncUnread);
    window.addEventListener("storage", syncUnread);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", syncUnread);
      window.removeEventListener("storage", syncUnread);
    };
  }, []);

  const isRouteActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const renderDesktopLink = (item: { name: string; href: string }) => {
    const isActive = isRouteActive(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        className={`no-underline text-[13px] xl:text-sm whitespace-nowrap rounded-full transition-colors ${
          isActive
            ? "bg-[#D4AF37]! text-[#151517]! font-semibold px-4 py-1.5"
            : "text-white/80 hover:text-white hover:bg-white/5! px-3 xl:px-3.5 py-1.5 font-medium"
        }`}
      >
        {item.name}
      </Link>
    );
  };

  return (
    <nav className="sticky top-0 z-50 h-[64px] w-full bg-[#1C1C1E] border-b border-white/10">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
        {/* Left: Keynata Logo */}
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 no-underline shrink-0 group"
          onClick={() => setMenuOpen(false)}
        >
          <span className="relative h-8 w-8 overflow-hidden flex items-center justify-center shrink-0">
            <Image
              src="/logo/Logo_no_Bg.svg"
              alt="Keynata"
              width={64}
              height={64}
              priority
              className="w-14 h-14 max-w-none object-contain transition-transform duration-200 group-hover:scale-105"
            />
          </span>
          <span className="text-[20px] font-bold tracking-tight text-[#FEFEFE]">
            Key<span className="text-[#D4AF37]">nata</span>
          </span>
        </Link>

        {/* Center: Primary Figma + Keynata Nav Pills */}
        <div className="hidden lg:flex items-center gap-1 min-w-0">
          {PRIMARY_NAV_ITEMS.map(renderDesktopLink)}
          <span
            aria-hidden="true"
            className="h-4 w-px bg-white/15 mx-1.5 shrink-0"
          />
          {EXTRA_NAV_ITEMS.map(renderDesktopLink)}
        </div>

        {/* Right: Notification Bell + User Profile */}
        <div className="flex items-center gap-3 shrink-0 relative">
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => {
              setNotificationOpen((prev) => !prev);
              setUserPopupOpen(false);
            }}
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-white/80 hover:text-[#D4AF37] hover:bg-white/10! transition-colors"
          >
            <Image src="/assets/Icon.svg" width={20} height={20} alt="Notifications" />
            {hasNotifications && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-[#1C1C1E]" />
            )}
          </button>

          {notificationOpen && (
            <div className="absolute right-0 top-full mt-2 z-50 p-6 w-[min(600px,calc(100vw-2rem))] rounded-2xl bg-[#FEFEFE] shadow-xl border border-[#EAE6DD]">
              <NotificationPopup
                notificationOpen={notificationOpen}
                setNotificationOpen={setNotificationOpen}
              />
            </div>
          )}

          <button
            type="button"
            aria-label="Account menu"
            onClick={() => {
              setUserPopupOpen((prev) => !prev);
              setNotificationOpen(false);
            }}
            className="relative h-9 w-9 rounded-full overflow-hidden border-2! border-transparent! hover:border-[#D4AF37]! transition-colors shrink-0"
          >
            <Image
              src="/assets/user.png"
              alt="User profile"
              width={36}
              height={36}
              className="h-full w-full object-cover"
            />
          </button>

          {userPopupOpen && (
            <UserPopup
              userPopupOpen={userPopupOpen}
              setUserPopupOpen={setUserPopupOpen}
              userLoggedIn={userLoggedIn}
              onNavigate={() => setUserPopupOpen(false)}
            />
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            className="lg:hidden flex h-9 w-9 items-center justify-center rounded-full text-white hover:text-[#D4AF37] hover:bg-white/10! transition-colors"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="lg:hidden bg-[#1C1C1E] border-b border-white/10 px-4 py-3 flex flex-col gap-1 shadow-xl">
          {ALL_NAV_ITEMS.map((item) => {
            const isActive = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`no-underline text-sm font-medium px-4 py-2.5 rounded-full transition-colors ${
                  isActive
                    ? "bg-[#D4AF37]! text-[#151517]! font-semibold"
                    : "text-white/80 hover:text-white hover:bg-white/5!"
                }`}
              >
                {item.name}
              </Link>
            );
          })}
        </div>
      )}
    </nav>
  );
}
