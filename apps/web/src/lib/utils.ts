import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function agentStatus(
  lastHeartbeatAt: Date | null | undefined,
  lastScanAt: Date | null | undefined,
): "online" | "offline" | "never_seen" | "scan_overdue" {
  if (!lastHeartbeatAt) return "never_seen";
  const ageMs = Date.now() - lastHeartbeatAt.getTime();
  if (ageMs > 15 * 60 * 1000) return "offline";
  if (lastScanAt) {
    const scanAge = Date.now() - lastScanAt.getTime();
    if (scanAge > 7 * 24 * 60 * 60 * 1000) return "scan_overdue";
  }
  return "online";
}
