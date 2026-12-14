// The DM screen: run the game from one page (see screen-view.tsx).
import Link from "next/link";
import { Suspense } from "react";
import { getScreen } from "@/lib/screen-data";
import { BottomNav } from "../../components/bottom-nav";
import { ScreenView } from "./screen-view";

export default function DmScreenPage() {
  return (
    <>
      <main className="mx-auto w-full max-w-md md:max-w-3xl md:px-8 lg:max-w-6xl lg:px-10 flex-1 px-5 pt-8 pb-28">
        <Suspense fallback={<div className="animate-pulse space-y-4"><div className="h-10 w-56 rounded bg-surface" /><div className="h-28 rounded-2xl bg-surface" /><div className="h-80 rounded-2xl bg-surface" /></div>}>
          <Screen />
        </Suspense>
      </main>
      <BottomNav active="campaign" />
    </>
  );
}

async function Screen() {
  const data = await getScreen();
  if (!data.campaign) return <p className="text-sm text-muted">Open a campaign first on <Link href="/campaigns" className="text-accent underline">Your campaigns</Link>.</p>;
  if (!data.isDm) return <p className="text-sm text-muted">The DM screen is for the DM. <Link href="/session" className="text-accent underline">Join the table in Session mode</Link>.</p>;
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">DM screen{data.campaign.oneShot ? " · one-shot" : ""}</p>
          <h1 className="mt-1 font-heading text-3xl font-bold leading-tight">{data.campaign.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/campaign" className="inline-flex h-10 items-center rounded-xl border border-line px-3 text-sm text-soft">Notes</Link>
          <Link href="/campaign?tab=map" className="inline-flex h-10 items-center rounded-xl border border-line px-3 text-sm text-soft">Mind map</Link>
          <Link href="/campaign/notes" className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm text-soft"><span className="h-2 w-2 rounded-full bg-danger" aria-hidden />Record</Link>
          <Link href="/session" className="inline-flex h-10 items-center rounded-xl bg-accent px-3 text-sm font-bold text-accent-text">Session mode</Link>
        </div>
      </header>
      <ScreenView data={data} />
    </>
  );
}
