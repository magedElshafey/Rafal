"use client";

import { useLayoutEffect, useEffectEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "@/i18n/navigation";

type Signal = "session" | "settled" | "read";
const eventName = "rafal-notifications";
let channel: BroadcastChannel | undefined;
let subscribers = 0;
let restoredUrl: string | undefined;

export function notifyChange(signal: Signal) {
  window.dispatchEvent(new CustomEvent(eventName, {detail: signal}));
  try {
    const sender = channel ?? new BroadcastChannel(eventName);
    sender.postMessage(signal);
    if (sender !== channel) sender.close();
  } catch { /* Focus also revalidates. */ }
}

// One subscription per mounted surface. A generation invalidates responses even
// when a server action has already been dispatched and cannot be aborted.
export function useNotificationLifecycle(refresh: (force: boolean) => void, privatePath?: string, observeReads = true) {
  const generation = useRef(0);
  const [concealed, setConcealed] = useState(false);
  const router = useRouter();
  const reconcile = useEffectEvent(refresh);
  function expired() {
    generation.current++;
    setConcealed(true);
    if (privatePath) router.replace({pathname: "/login", query: {returnTo: privatePath, state: "session-expired"}});
  }
  useLayoutEffect(() => {
    const version = generation;
    let hidden = false;
    function conceal() {
      hidden = true;
      generation.current++;
      setConcealed(true);
    }
    function restore() {
      if (document.visibilityState === "hidden") return;
      const force = hidden;
      hidden = false;
      reconcile(force);
    }
    function visibility() {
      if (document.visibilityState === "hidden") conceal();
      else restore();
    }
    function signal(value: unknown) {
      if (value === "session") flushSync(conceal);
      if (value === "read" && observeReads && document.visibilityState !== "hidden") reconcile(true);
    }
    // App Router can replay an old RSC payload on Back without fetching. The
    // authenticated shell observes the traversal before the page mounts.
    const recordTraversal = () => {restoredUrl = window.location.href;};
    if (!privatePath) window.addEventListener("popstate", recordTraversal, true);
    let replay: number | undefined;
    if (privatePath && restoredUrl === window.location.href) {
      conceal();
      replay = window.setTimeout(() => {restoredUrl = undefined; restore();}, 0);
    }
    const local = (event: Event) => { if (event instanceof CustomEvent) signal(event.detail); };
    const pagehide = () => flushSync(conceal);
    const pageshow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      // A restored private document may predate the current HttpOnly session.
      // Re-enter its server guard before displaying its cached DOM.
      if (privatePath || /\/(notifications|account\/settings)\/?$/.test(window.location.pathname)) window.location.reload();
      else restore();
    };
    subscribers++;
    try { channel ??= new BroadcastChannel(eventName); } catch { /* Focus fallback. */ }
    const remote = (event: MessageEvent<unknown>) => {
      if (event.data === "settled") {
        if (privatePath) window.location.reload();
        else restore();
      } else signal(event.data);
    };
    channel?.addEventListener("message", remote);
    window.addEventListener(eventName, local);
    window.addEventListener("focus", restore);
    window.addEventListener("pagehide", pagehide);
    window.addEventListener("pageshow", pageshow);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.clearTimeout(replay);
      window.removeEventListener("popstate", recordTraversal, true);
      version.current++;
      channel?.removeEventListener("message", remote);
      if (--subscribers === 0) {channel?.close(); channel = undefined;}
      window.removeEventListener(eventName, local);
      window.removeEventListener("focus", restore);
      window.removeEventListener("pageshow", pageshow);
      window.removeEventListener("pagehide", pagehide);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [observeReads, privatePath]);
  return {generation, concealed, setConcealed, expired};
}
