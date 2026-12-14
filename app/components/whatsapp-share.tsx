"use client";
// "Send to WhatsApp": opens WhatsApp (the app on phones, WhatsApp Web on computers) with the text ready,
// so the player picks their group and presses send. `{link}` in the text becomes a link to this app.
import { useState } from "react";

export function shareText(text: string, path = "/") {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return text.replaceAll("{link}", `${origin}${path}`);
}

export function whatsappUrl(text: string) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function WhatsAppShare({ text, path = "/", label = "WhatsApp", className = "" }: { text: string; path?: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1">
      <a href={whatsappUrl(text)} target="_blank" rel="noopener noreferrer"
        onClick={(e) => { e.currentTarget.href = whatsappUrl(shareText(text, path)); }}
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#1f7a4d] px-2.5 text-xs font-bold text-white ${className}`}>
        <WaIcon />{label}
      </a>
      <button type="button" aria-label="Copy the message"
        onClick={async () => { try { await navigator.clipboard.writeText(shareText(text, path)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* no clipboard */ } }}
        className="inline-flex min-h-9 items-center px-1.5 text-xs text-muted underline">{copied ? "Copied" : "Copy"}</button>
    </span>
  );
}

function WaIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3Z" />
    </svg>
  );
}
