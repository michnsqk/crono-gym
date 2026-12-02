import { useSyncExternalStore } from "react";

let immersiveCount = 0;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function setImmersiveEditorActive(active: boolean): void {
  const next = active ? immersiveCount + 1 : Math.max(0, immersiveCount - 1);
  if (next !== immersiveCount) {
    immersiveCount = next;
    notify();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return immersiveCount > 0;
}

/**
 * Returns true while a full-screen editor (such as RoutineEditor) is mounted,
 * allowing AppShell to hide MobileNav and the floating Cronos IA button cleanly.
 */
export function useImmersiveEditorActive(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
