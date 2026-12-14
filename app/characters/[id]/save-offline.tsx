"use client";
// Keeps a copy of this sheet on the device (lib/offline-sheets.ts) so it opens with no signal,
// and asks the service worker to refresh its copy of the offline page (the page that draws it).
import { useEffect } from "react";
import { saveSheet } from "@/lib/offline-sheets";

export function SaveOffline({ id, name, props, sheetStyle }: { id: string; name: string; props: Record<string, unknown>; sheetStyle: unknown }) {
  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return; // offline: keep the last good copy
    saveSheet({ id, name, savedAt: new Date().toISOString(), props, sheetStyle });
    navigator.serviceWorker?.controller?.postMessage({ type: "refresh-offline" });
  }, [id, name, props, sheetStyle]);
  return null;
}
