// The DM's fight sheet: every monster and NPC of a saved fight, ready to run at the table.
import { Suspense } from "react";
import { getFightSheet } from "@/lib/fights-data";
import { BottomNav } from "../../../components/bottom-nav";
import { FightSheet } from "./sheet-view";

export default function FightSheetPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <main className="mx-auto w-full max-w-md md:max-w-3xl md:px-8 lg:max-w-6xl lg:px-10 flex-1 px-4 pt-6 pb-36">
        <Suspense fallback={<div className="animate-pulse space-y-4"><div className="h-10 w-56 rounded bg-surface" /><div className="h-96 rounded-2xl bg-surface" /></div>}>
          <Sheet params={params} />
        </Suspense>
      </main>
      <BottomNav active="home" />
    </>
  );
}

async function Sheet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FightSheet {...await getFightSheet(id)} />;
}
