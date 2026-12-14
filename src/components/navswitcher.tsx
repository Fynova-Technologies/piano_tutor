"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Navbar from "@/components/navbar";
import UnauthUserNavbar from "@/components/navbar2";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { setSessionStorageUserId } from "@/datastore/sessionstorage";

const APP_ROUTES = [
  "/dashboard",
  "/library",
  "/librarysongs",
  "/method",
  "/techniques",
  "/sasr",
  "/sasrlesson",
  "/reports",
  "/videos",
  "/group-play",
  "/ai-analysis",
  "/lessons",
  "/my-sheet",
  "/preferences",
  "/settings",
  "/instrument-settings",
  "/accounts",
  "/teacher",
  "/student-classes",
  "/join-classroom",
  "/fallingkeys",
  "/practice",
  "/visualize",
  "/musicsheet",
  "/musiclibrary",
];

function matchesPrefix(pathname: string | null | undefined, prefix: string): boolean {
  if (!pathname) return false;
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export default function NavbarSwitcher() {
  const pathname = usePathname();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    getSupabaseBrowserClient().auth.getSession().then(({ data: { session } }: any) => {
      setIsAuthenticated(!!session);
      setSessionStorageUserId(session?.user?.id ?? null);
    });

    const {
      data: { subscription },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } = getSupabaseBrowserClient().auth.onAuthStateChange((_event: any, session: any) => {
      setIsAuthenticated(!!session);
      setSessionStorageUserId(session?.user?.id ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Standalone Library & Sound Admin Platform runs without the student piano navbar
  if (
    matchesPrefix(pathname, "/studio-admin") ||
    matchesPrefix(pathname, "/library/manage")
  ) {
    return null;
  }

  if (APP_ROUTES.some((route) => matchesPrefix(pathname, route))) {
    return <Navbar />;
  }

  return isAuthenticated ? <Navbar /> : <UnauthUserNavbar />;
}
