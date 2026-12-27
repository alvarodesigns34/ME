export type HapticKind = "light" | "medium" | "success" | "warning";

const PATTERNS: Record<HapticKind, number | number[]> = {
  light: 8,
  medium: 16,
  success: [10, 35, 14],
  warning: [18, 40, 18],
};

/**
 * Triggers subtle haptic feedback when supported by the host browser/device.
 */
export function triggerHaptic(kind: HapticKind = "light"): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(PATTERNS[kind]);
    }
  } catch {
    // Gracefully ignored on browsers without Vibration API (e.g., iOS Safari)
  }
}
