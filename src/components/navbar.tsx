"use client";

import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import UserPopup from "@/features/components/userpopup";
import NotificationPopup from "@/features/components/notification";
import Link from "next/link";
import { getUnreadCount } from "@/utils/notification";
import { useNotificationEngine } from "@/hooks/usenotificationsengine";

const navItems = [
  { name: "Dashboard", href: "/dashboard" },
  { name: "Library", href: "/library" },
  { name: "Methods", href: "/method" },
  { name: "Techniques", href: "/techniques" },
  { name: "SASR", href: "/sasr" },
  { name: "Videos", href: "/videos" },
  { name: "Group Play", href: "/group-play" },
  { name: "Reports", href: "/reports" },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const [userLoggedIn, setUserLoggedIn] = useState(false);
  const [userPopupOpen, setUserPopupOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [hasNotifications, setHasNotifications] = useState(false);

  useEffect(() => {
    const checkNotifications = () => {
      const stored = localStorage.getItem("notifications");
      const list = stored ? JSON.parse(stored) : [];
      setHasNotifications(list.length > 0);
    };
    checkNotifications();
    const interval = setInterval(checkNotifications, 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const getSession = async () => {
      try {
        const { data, error } = await getSupabaseBrowserClient().auth.getSession();
        if (data.session) setUserLoggedIn(true);
        if (error) throw error;
      } catch (error) {
        console.log("Error getting session:", error);
      }
    };
    void getSession();
  }, []);

  useNotificationEngine();

  useEffect(() => {
    const checkNotifications = () => setHasNotifications(getUnreadCount() > 0);
    checkNotifications();
    const interval = setInterval(checkNotifications, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <nav className="bg-[#0A0A0B] border-b border-white/10 shadow-sm px-4 py-3 sm:px-6 relative w-full max-w-full">
      <div className="w-full mx-auto flex items-center justify-between gap-3">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 no-underline shrink-0">
          <div className="flex items-center gap-2">
            <Image
              src="/logo/Complete_Logo_no_bg.svg"
              alt="Keynata"
              width={100}
              height={100}
              className="rounded-full"
            />
          </div>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`font-medium px-2.5 xl:px-3.5 py-2 rounded-full transition-all duration-200 no-underline text-[13px] xl:text-sm whitespace-nowrap ${
                  isActive
                    ? "bg-[#D4AF37]! text-[#0a0a0a]"
                    : "text-white hover:text-[#D4AF37]"
                }`}
              >
                {item.name}
              </Link>
            );
          })}
        </div>

        {/* Right Side */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Notification */}
          <button
            type="button"
            aria-label="Notifications"
            className="relative text-gray-400 hover:text-[#D4AF37] bg-transparent border-none transition-colors"
            onClick={() => setNotificationOpen(!notificationOpen)}
          >
            <Image src="/assets/Icon.svg" width={24} height={24} alt="bell" />
            {hasNotifications && (
              <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full" />
            )}
          </button>

          {notificationOpen && (
            <div className="absolute right-4 top-full mt-2 z-20 p-6 w-[min(600px,calc(100vw-2rem))] rounded-2xl bg-[#FEFEFE] shadow-xl">
              <NotificationPopup
                notificationOpen={notificationOpen}
                setNotificationOpen={setNotificationOpen}
              />
            </div>
          )}

          {/* Profile */}
          <div className="rounded-full cursor-pointer overflow-hidden border-2 border-transparent hover:border-[#D4AF37] transition-colors">
            <Image
              src="/assets/user.png"
              alt="User"
              width={36}
              height={36}
              onClick={() => setUserPopupOpen(!userPopupOpen)}
            />
          </div>

          {userPopupOpen && (
            <div className="absolute right-4 top-full mt-2 bg-[#FEFEFE] rounded-2xl shadow-xl py-2 z-20">
              <UserPopup
                userPopupOpen={userPopupOpen}
                setUserPopupOpen={setUserPopupOpen}
                userLoggedIn={userLoggedIn}
                onNavigate={() => setUserPopupOpen(false)}
              />
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            className="lg:hidden text-white hover:text-[#D4AF37] transition-colors"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="lg:hidden mt-3 border-t border-white/10 pt-4 pb-2 flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`text-sm font-medium px-4 py-2.5 rounded-full transition-all duration-200 no-underline ${
                  isActive
                    ? "bg-[#D4AF37]! text-[#0a0a0a]"
                    : "text-white/80 hover:text-[#D4AF37] hover:bg-white/5"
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
