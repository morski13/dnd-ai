// Home screen: your campaign, the session card and the main menu.
import Link from "next/link";
import { Suspense } from "react";
import { getHomeData } from "@/lib/home-data";
import type { lastSessionStrip } from "@/lib/stats-data";
import { logOut } from "./auth-actions";
import { BottomNav } from "./components/bottom-nav";
import { ChatIcon, MapIcon, PersonIcon, ScrollIcon, SparkIcon, SwordsIcon } from "./components/icons";
import { JoinForm } from "./join-form";
import { Logo } from "./components/logo";
import { StartSessionButton } from "./session/start-button";
import { PartyLevelCard } from "./party-level";
import { InstallApp } from "./components/install-app";
import { WhatsAppShare } from "./components/whatsapp-share";

export default function HomePage() {
  return (
    <>
      <main className="mx-auto w-full max-w-md md:max-w-3xl md:px-8 lg:max-w-6xl lg:px-10 flex-1 px-5 pt-10 pb-28">
        <Suspense fallback={<HomeSkeleton />}>
          <Home />
        </Suspense>
      </main>
      <BottomNav active="home" />
    </>
  );
}

async function Home() {
  const data = await getHomeData();

  if (!data.campaign) {
    return (
      <>
        <Header label="Welcome" title={data.displayName} subtitle={null} initial={data.displayName} username={data.username} />
        <div className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <p className="font-semibold">Join your campaign</p>
          <p className="mt-1 text-sm text-muted">Ask your DM for the invite code and enter it here.</p>
          <JoinForm />
        </div>
        <Link href="/campaigns" className="mt-4 flex items-center justify-between rounded-2xl border border-accent-line bg-accent-surface p-5">
          <span><span className="block font-semibold">Or start your own campaign</span><span className="mt-1 block text-sm text-muted">Be the DM: invite your players with a code.</span></span>
          <span className="text-accent">→</span>
        </Link>
      </>
    );
  }

  const { campaign } = data;
  const subtitle = [campaign.homeBase, campaign.partyLevel && `Party level ${campaign.partyLevel}`]
    .filter(Boolean)
    .join(" · ");
  const live = data.activeSessionNumber !== null;

  // Home only shows what the bottom menu doesn't: Characters, Session, Dice, Stats and Campaign are one tap away there.
  const tools: { Icon: typeof PersonIcon; title: string; sub: string; href: string }[] = data.isDm
    ? [
      { Icon: ScrollIcon, title: "DM screen", sub: "Trackers, read-aloud text, the party", href: "/campaign/screen" },
      { Icon: SwordsIcon, title: "Fight planner", sub: "Plan and balance fights", href: "/fights" },
      { Icon: MapIcon, title: "Battle maps", sub: "Upload maps, fit the squares", href: "/maps" },
    ]
    : [{ Icon: SwordsIcon, title: "Practice fight", sub: "How would you do? Uses your real dice", href: "/practice" }];
  tools.push({ Icon: ChatIcon, title: data.unreadMessages ? `Messages · ${data.unreadMessages} new` : "Messages", sub: data.isDm ? "Whisper to one player" : "Whisper to the DM or a friend", href: "/messages" });
  const extras = [{ title: "The Tavern", sub: "ask the AI", href: "/tavern" }, { title: "Homebrew", sub: data.isDm ? "monsters, spells" : "ask your DM", href: "/homebrew" }];

  return (
    <>
      <Header label="Your campaign" title={campaign.name} subtitle={subtitle} initial={data.displayName} username={data.username} />
      <Link href="/campaigns" className="mt-1 inline-flex min-h-10 items-center gap-1 text-sm text-accent underline">
        {data.campaignCount > 1 ? `Switch campaign (${data.campaignCount})` : "Your campaigns · start a new one"}
      </Link>

      <div className="mt-7 grid gap-5 lg:grid-cols-3">
      {/* Session card */}
      <section className="rounded-[18px] border border-accent-line bg-accent-surface p-5 lg:col-span-2 lg:p-7">
        <div className="flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-accent">
            {live ? "Live now" : "Session mode"}
          </p>
          {campaign.schedule && <p className="text-sm text-soft">{campaign.schedule}</p>}
        </div>
        <h2 className="mt-3 font-heading text-2xl font-semibold">
          {live ? `Session ${data.activeSessionNumber} is live` : `Session ${data.nextSessionNumber} is ready`}
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-soft">
          All rolls are saved and turned into stats when the session ends.
        </p>
        {live ? (
          <Link href="/session" className="mt-5 inline-flex h-12 items-center rounded-xl bg-accent px-6 text-[15px] font-bold text-accent-text">
            Join the table
          </Link>
        ) : null}
        {live && data.isDm ? (
          <div className="mt-3"><WhatsAppShare label="Tell the group" path="/session" text={`Session ${data.activeSessionNumber} of ${campaign.name} is live! Grab your dice and join the table: {link}`} /></div>
        ) : null}
        {live ? null : data.isDm ? (
          <StartSessionButton />
        ) : (
          <p className="mt-5 text-sm text-muted">Waiting for the DM to start.</p>
        )}
      </section>

      {data.isDm ? (
        <section className="flex flex-col rounded-2xl border border-line bg-surface-2 p-4 lg:p-6">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">Invite your players</p>
          <p className="mt-2 text-sm text-soft">
            Players create an account, then enter this code:
          </p>
          <p className="mt-2 font-heading text-2xl font-bold tracking-[0.2em] text-accent lg:mt-auto lg:text-3xl">
            {campaign.inviteCode}
          </p>
          <div className="mt-3"><WhatsAppShare label="Send to the group" text={`Join our D&D ${campaign.name ? `campaign "${campaign.name}"` : "campaign"}! Make an account at {link} and enter the invite code ${campaign.inviteCode}`} /></div>
        </section>
      ) : (
        <section className="hidden flex-col justify-center rounded-2xl border border-line bg-surface-2 p-6 lg:flex">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">Last session</p>
          <p className="mt-2 font-heading text-2xl font-bold">{data.lastSession ? `Session ${data.lastSession.number}` : "None yet"}</p>
          {data.lastSession?.title && <p className="mt-1 text-soft">{data.lastSession.title}</p>}
        </section>
      )}
      </div>

      {/* the few tools the bottom menu doesn't have */}
      <section className="mt-5" aria-label="Tools">
        <ul className="flex flex-col gap-2 md:grid md:grid-cols-2 md:gap-3 lg:grid-cols-4">
          {tools.map(({ Icon, title, sub, href }, i) => (
            <li key={title} className="animate-rise" style={{ "--i": i } as React.CSSProperties}>
              <Link href={href} className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 transition-colors active:border-accent md:hover:border-accent-line">
                <Icon className="h-6 w-6 shrink-0 text-accent" />
                <span className="min-w-0 flex-1"><span className="block font-bold leading-snug">{title}</span><span className="block truncate text-sm text-muted">{sub}</span></span>
                <span aria-hidden className="text-muted">›</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 px-1 text-sm">
          {extras.map((x) => (
            <Link key={x.title} href={x.href} className="inline-flex min-h-10 items-center gap-1.5 text-soft">
              <SparkIcon className="h-4 w-4 text-accent" /><b className="font-semibold text-text">{x.title}</b><span className="text-muted">· {x.sub}</span>
            </Link>
          ))}
        </p>
      </section>

      <InstallApp />
      <LastSession strip={data.strip} />

      {data.behind.length > 0 && (
        <section className="mt-5 rounded-2xl border border-success-line bg-success-bg p-4" aria-label="Level up">
          <p className="font-heading text-xl font-bold">Your DM says: level {campaign.levelUpTo}!</p>
          <ul className="mt-2 flex flex-col gap-2">
            {data.behind.map((c) => (
              <li key={c.id}>
                <Link href={`/characters/${c.id}/level-up${campaign.levelUpTo! > c.level + 1 ? `?to=${campaign.levelUpTo}` : ""}`}
                  className="flex min-h-12 items-center gap-3 rounded-xl bg-bg px-3 py-2">
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{c.name}</span><span className="block text-sm text-muted">Level {c.level} → {campaign.levelUpTo}{" "}· your saved plan is used</span></span>
                  <span className="shrink-0 font-bold text-accent">Level up ›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {data.isDm && <PartyLevelCard campaignId={campaign.id} level={campaign.partyLevel ?? null} target={campaign.levelUpTo} party={data.party} />}

      {data.lastSession && (
        <p className="mt-6 text-center text-xs text-muted">
          Last session: {data.lastSession.number}
          {data.lastSession.title ? ` · ${data.lastSession.title}` : ""}
        </p>
      )}
    </>
  );
}

function Header({ label, title, subtitle, initial, username = null }: {
  label: string; title: string; subtitle: string | null; initial: string; username?: string | null;
}) {
  return (
    <header className="flex items-start justify-between gap-4">
      <div>
        <p className="flex items-center gap-2 text-xs uppercase tracking-[0.12em] text-muted">
          <Logo decorative className="h-6 w-6" />
          {label}
        </p>
        <h1 className="mt-1 font-heading text-3xl font-bold leading-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] text-muted">{subtitle}</p>}
      </div>
      {/* Tap your initial to log out */}
      <details className="relative shrink-0">
        <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-surface font-bold [&::-webkit-details-marker]:hidden">
          {initial.charAt(0).toUpperCase()}
        </summary>
        <form action={logOut} className="absolute right-0 z-10 mt-2 flex flex-col items-end gap-1 rounded-xl border border-line bg-surface-2 p-2">
          {username && <p className="whitespace-nowrap px-2 pt-1 text-xs text-muted">Logged in as <b className="text-soft">@{username}</b></p>}
          <button className="h-11 whitespace-nowrap rounded-xl border border-line bg-surface px-4 text-sm">
            Log out
          </button>
        </form>
      </details>
    </header>
  );
}

function HomeSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-3 w-28 rounded bg-surface" />
      <div className="mt-3 h-8 w-56 rounded bg-surface" />
      <div className="mt-7 h-52 rounded-[18px] bg-surface" />
      <div className="mt-5 flex flex-col gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-16 rounded-2xl bg-surface" />
        ))}
      </div>
    </div>
  );
}

/** "Last session": the MVP, two awards, the biggest moment and the recap; or how to get stats at all. */
function LastSession({ strip }: { strip: Awaited<ReturnType<typeof lastSessionStrip>> }) {
  if (!strip) {
    return (
      <Link href="/characters" className="mt-5 flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-soft">
        <span aria-hidden className="text-xl text-accent">✦</span>
        <span className="min-w-0 flex-1">No session stats yet. Open a character and turn on <b className="text-text">Track game</b> at the table: every roll then turns into stats, awards and a recap.</span>
      </Link>
    );
  }
  return (
    <section className="mt-5 rounded-2xl border border-line bg-surface-2 p-4 lg:p-6" aria-label="Last session">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs uppercase tracking-[0.12em] text-muted">Last session · Session {strip.number}{strip.title ? ` · ${strip.title}` : ""}</p>
        <span className="flex shrink-0 gap-3">
          <Link href={`/stats/wrapped?s=${strip.number}`} className="inline-flex min-h-10 items-center text-sm font-semibold text-accent underline">Wrapped</Link>
          <Link href={`/stats/recap?s=${strip.number}`} className="inline-flex min-h-10 items-center text-sm font-semibold text-accent underline">Read the recap</Link>
        </span>
      </div>
      <div className="mt-2 grid gap-2 md:grid-cols-4">
        {strip.mvp && (
          <div className="rounded-xl border border-accent-line bg-accent-surface px-3 py-2">
            <p className="text-xs text-muted">MVP</p>
            <p className="font-heading text-xl font-bold">🏆 {strip.mvp}</p>
          </div>
        )}
        {strip.awards.map((a) => (
          <div key={a.id} className="rounded-xl bg-bg px-3 py-2">
            <p className="text-xs text-muted">{a.emoji} {a.title}</p>
            <p className="font-semibold">{a.winners.join(", ")} <span className="text-sm font-normal text-soft">· {a.value}</span></p>
          </div>
        ))}
        {strip.moment && <p className="rounded-xl bg-bg px-3 py-2 text-sm text-soft md:col-span-1">{strip.moment}</p>}
      </div>
    </section>
  );
}
