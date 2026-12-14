"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient";
import { clearSettingsCache } from "@/lib/settings/settingsCache";

export type LogoutButtonProps = {
  onAfterSignOut?: () => void;
  className?: string;
  children?: ReactNode;
};

export default function LogoutButton({
  onAfterSignOut,
  className,
  children,
}: LogoutButtonProps) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await getSupabaseBrowserClient().auth.signOut();
    } catch {
      /* ignore sign-out network errors and proceed with local cleanup */
    }
    clearSettingsCache();
    onAfterSignOut?.();
    router.push("/login");
    router.refresh();
  };

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={signingOut}
      className={
        className ??
        "text-[#151517] text-[16px] font-normal px-4 py-2 rounded-lg text-left disabled:opacity-60"
      }
    >
      {children ?? (signingOut ? "Signing out..." : "Logout")}
    </button>
  );
}
