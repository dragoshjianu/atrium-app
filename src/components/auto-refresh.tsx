"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// The refresh of the board and of the approvals (docs/app.md, F6, K12): every 15 seconds while the tab is visible,
// and not while a dialog or a menu is open. router.refresh() renders the server components again and keeps the
// state of the client ones, so the chosen participants stay chosen.
export function AutoRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]') !== null) return;
      router.refresh();
    }, seconds * 1000);
    return () => window.clearInterval(timer);
  }, [router, seconds]);
  return null;
}
