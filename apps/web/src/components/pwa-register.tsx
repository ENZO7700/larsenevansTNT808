"use client";

import { useEffect } from "react";

/** Registers shell SW + logs install. Does not enable Web Push. */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;

    const onInstalled = () => {
      console.info("[leavs] appinstalled");
    };
    window.addEventListener("appinstalled", onInstalled);

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch((err) => console.warn("[leavs] sw register failed", err));

    return () => window.removeEventListener("appinstalled", onInstalled);
  }, []);

  return null;
}
