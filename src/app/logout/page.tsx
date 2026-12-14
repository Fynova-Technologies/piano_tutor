"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { clearSettingsCache } from "@/lib/settings/settingsCache";

export default function LogoutPage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;

    async function performSignOut() {
      try {
        await getSupabaseBrowserClient().auth.signOut();
      } catch {
        /* ignore sign-out errors and continue redirect */
      }
      clearSettingsCache();
      if (!active) return;
      router.replace("/login");
      router.refresh();
    }

    void performSignOut();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-[#FAF8F2] flex items-center justify-center px-4">
      <div className="bg-white border border-[#E7E3D8] rounded-2xl shadow-sm px-8 py-7 max-w-sm w-full text-center">
        <div
          className="w-8 h-8 mx-auto mb-4 rounded-full border-2 border-[#581845] border-t-transparent animate-spin"
          aria-hidden="true"
        />
        <h1 className="text-[18px] font-semibold text-[#151517]">
          Signing you out
        </h1>
        <p className="mt-1.5 text-[14px] text-[#6E6E73]">
          Clearing your session and returning to login...
        </p>
      </div>
    </div>
  );
}
