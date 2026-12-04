"use client"

import { getSupabaseBrowserClient } from "@/lib/supabase/browserclient"
import { useRouter } from "next/navigation"

export default function LogoutButton({ onAfterSignOut }: { onAfterSignOut?: () => void }) {
  const router = useRouter()

  const handleLogout = async () => {
    try {
      await getSupabaseBrowserClient().auth.signOut({ scope: "local" })
    } catch {
      /* ignore local sign-out errors and continue redirect */
    }
    onAfterSignOut?.()
    router.push("/login") // redirect to login page
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      className=" text-[#151517] text-[16px] font-normal px-4 py-2 rounded-lg"
    >
      Logout
    </button>
  )
}