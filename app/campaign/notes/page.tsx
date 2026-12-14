// Session notes: record the table (or paste what happened) and get a notes page in the Campaign.
import Link from "next/link";
import { Suspense } from "react";
import { audioAi } from "@/lib/ai/audio";
import { aiProviders } from "@/lib/ai/client";
import { vaultContext } from "@/lib/vault-data";
import { BottomNav } from "../../components/bottom-nav";
import { NotesRecorder } from "./recorder";

export default function SessionNotesPage() {
  return (
    <>
      <main className="mx-auto w-full max-w-md md:max-w-3xl md:px-8 flex-1 px-5 pt-8 pb-28">
        <Suspense fallback={<div className="animate-pulse space-y-4"><div className="h-10 w-56 rounded bg-surface" /><div className="h-64 rounded-2xl bg-surface" /></div>}>
          <Notes />
        </Suspense>
      </main>
      <BottomNav active="campaign" />
    </>
  );
}

async function Notes() {
  const c = await vaultContext();
  if (!c.campaign) return <p className="text-sm text-muted">Open a campaign first on <Link href="/campaigns" className="text-accent underline">Your campaigns</Link>.</p>;
  if (!c.isDm) return <p className="text-sm text-muted">Session notes are made by the DM. The ones they share show up on the <Link href="/campaign" className="text-accent underline">Campaign</Link> page.</p>;
  const [{ data: s }, { data: chars }] = await Promise.all([
    c.supabase.from("sessions").select("number, title, started_at, ended_at").eq("campaign_id", c.campaign.id).order("number", { ascending: false }).limit(1).maybeSingle(),
    c.supabase.from("characters").select("name").eq("campaign_id", c.campaign.id),
  ]);
  const n = s?.number ?? 1;
  const title = `Session ${n} notes${s?.title ? ` · ${s.title}` : ""}`;
  return (
    <>
      <header>
        <p className="text-xs uppercase tracking-[0.12em] text-muted">Session notes · {c.campaign.name}</p>
        <h1 className="mt-1 font-heading text-3xl font-bold leading-tight">Record the table</h1>
        <p className="mt-2 text-sm text-soft">Put the phone in the middle of the table and press Record. When you finish, the AI writes the notes: what happened, who you met, loot and open threads. Or type what happened yourself.</p>
      </header>
      <NotesRecorder campaignId={c.campaign.id} defaultTitle={title} canRecord={!!audioAi()} aiReady={aiProviders().length > 0}
        names={(chars ?? []).map((x) => x.name as string).filter(Boolean).join(", ")} />
    </>
  );
}
