"use client";
// The offline page, opened in place of any page that couldn't load. If that page was a character sheet
// kept on this device (lib/offline-sheets.ts), the sheet is drawn from the copy: rolls work and wait on the
// phone until the internet is back. Otherwise: the sheets on this device, and "Try again".
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { listSheets, loadSheet, sheetIdFromPath, type SheetSnapshot } from "@/lib/offline-sheets";
import { cleanSheetStyle } from "@/lib/themes";
import { LookProvider, Zoomed } from "../characters/[id]/look";
import { CharacterSheet } from "../characters/[id]/sheet";

type Props = Parameters<typeof CharacterSheet>[0];
const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString();
};

export function OfflineSheet() {
  // read the device only after the first paint (the server has no idea what's on the phone)
  const [state, setState] = useState<{ snap: SheetSnapshot | null; list: { id: string; name: string; savedAt: string }[] } | null>(null);
  useEffect(() => {
    const id = sheetIdFromPath(location.pathname);
    const read = () => setState({ snap: id ? loadSheet(id) : null, list: listSheets() });
    const t = setTimeout(read, 0);
    return () => clearTimeout(t);
  }, []);

  if (state?.snap) {
    const s = state.snap;
    return (
      <LookProvider characterId={s.id} initial={cleanSheetStyle(s.sheetStyle)}>
        <main className="mx-auto w-full max-w-md md:max-w-3xl md:px-8 lg:max-w-6xl lg:px-10 flex-1 px-5 pt-4 pb-60">
          <p className="mb-4 flex items-center gap-2 rounded-xl border border-accent-line bg-accent-surface px-3 py-2 text-sm text-soft" role="status">
            <span aria-hidden>📴</span>
            <span className="min-w-0 flex-1">Offline · the copy saved on this phone {ago(s.savedAt)}. Rolls wait here and are sent when you&apos;re back online.</span>
            { }
            <a href={location.pathname} className="shrink-0 font-bold text-accent underline">Retry</a>
          </p>
          <Zoomed><CharacterSheet {...(s.props as unknown as Props)} /></Zoomed>
        </main>
      </LookProvider>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16 text-center">
      <p className="text-5xl" aria-hidden>📴</p>
      <h1 className="mt-4 font-heading text-3xl font-bold">No internet</h1>
      <p className="mt-3 text-soft">This page needs a connection. Character sheets you opened on this phone still work: rolls wait here and are sent when you&apos;re back online.</p>
      {state && state.list.length > 0 && (
        <ul className="mt-6 flex flex-col gap-2 text-left">
          {state.list.map((c) => (
            <li key={c.id}>
              { }
              <a href={`/characters/${c.id}`} className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-surface px-4">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="block text-xs text-muted">Saved {ago(c.savedAt)}</span></span>
                <span className="font-bold text-accent">Open ›</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is the point: try the network again */}
      <a href="/" className="mt-6 inline-flex h-12 items-center justify-center rounded-xl bg-accent px-6 font-bold text-accent-text">Try again</a>
      <p className="mt-8 text-xs text-muted">{APP_NAME}</p>
    </main>
  );
}
