// Private messages between the people in your campaign (see inbox-view.tsx).
import Link from "next/link";
import { Suspense } from "react";
import { getInbox } from "@/lib/messages-data";
import { BottomNav } from "../components/bottom-nav";
import { InboxView } from "./inbox-view";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function MessagesPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <main className="mx-auto w-full max-w-md md:max-w-3xl md:px-8 lg:max-w-6xl lg:px-10 flex-1 px-5 pt-8 pb-28">
        <Link href="/" className="text-xs uppercase tracking-[0.12em] text-muted">← Home</Link>
        <h1 className="mt-1 font-heading text-3xl font-bold leading-tight">Messages</h1>
        <p className="mt-1 text-sm text-soft">Private: only you and the person you write to can read them.</p>
        <Suspense fallback={<div className="mt-5 animate-pulse space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-2xl bg-surface" />)}</div>}>
          <Inbox searchParams={searchParams} />
        </Suspense>
      </main>
      <BottomNav active="home" />
    </>
  );
}

async function Inbox({ searchParams }: { searchParams: SP }) {
  const [inbox, sp] = await Promise.all([getInbox(), searchParams]);
  if (!inbox.campaign) return <p className="mt-5 text-sm text-muted">Open a campaign first on <Link href="/campaigns" className="text-accent underline">Your campaigns</Link>.</p>;
  if (inbox.missing) return <p className="mt-5 rounded-2xl border border-danger-line bg-danger-bg p-4 text-sm text-danger">Run supabase/41-companions-messages.sql in Supabase first.</p>;
  return <InboxView inbox={inbox} initialTo={typeof sp.to === "string" ? sp.to : null} />;
}
