"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Navbar from "@/components/navbar";
import UnauthUserNavbar from "@/components/navbar2";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { setSessionStorageUserId } from "@/datastore/sessionstorage";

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
    pathname?.startsWith("/studio-admin") ||
    pathname?.startsWith("/library/manage")
  ) {
    return null;
  }

  return isAuthenticated ? <Navbar /> : <UnauthUserNavbar />;
}