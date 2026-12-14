// Shown by the installed app when a page can't load without internet (the service worker keeps a copy of this
// page and the files it needs). A character sheet kept on the phone opens here (offline-sheet.tsx).
import { OfflineSheet } from "./offline-sheet";

export default function OfflinePage() {
  return <OfflineSheet />;
}
