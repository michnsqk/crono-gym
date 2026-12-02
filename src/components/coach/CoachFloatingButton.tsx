/**
 * CoachFloatingButton.tsx — disparador de "Cronos IA".
 *
 * Cápsula flotante horizontal estilo iOS que se sitúa sobre el MobileNav
 * respetando `--cronos-nav-height`. Un único foco visual: el nombre "Cronos IA"
 * con el icono de chispa `✦` y un indicador brillante de pulso neón. Al tocarlo
 * se abre el asistente (CronosBottomSheet, ahora en modo pantalla completa).
 */

import { Suspense, lazy, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@lib/supabase";
import { useActiveSession } from "@/context/ActiveSessionContext";
import { useImmersiveEditorActive } from "@/components/shell/immersiveEditorStore";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ACCENT } from "@/design/tokens";
import { CRONOS_LABELS as T } from "@/lib/i18n";

const loadCronosBottomSheet = () => import("./CronosBottomSheet");

const LazyCronosBottomSheet = lazy(() =>
  loadCronosBottomSheet().then((m) => ({ default: m.CronosBottomSheet })),
);

export const COACH_PORTAL_PATH = "/coach/portal";
const WORKOUT_PATH = "/entrenar";
export const FAB_Z_INDEX = 55;

export interface CoachFloatingButtonProps {
  userId?: string | null;
}

export function CoachFloatingButton({ userId }: CoachFloatingButtonProps = {}) {
  const { pathname } = useLocation();
  const { session } = useActiveSession();
  const isEditorImmersive = useImmersiveEditorActive();
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);

  const [resolved, setResolved] = useState<string | null | undefined>(userId);
  const answer = userId !== undefined ? userId : resolved;

  useEffect(() => {
    if (userId !== undefined) {
      setResolved(userId);
      return;
    }
    let alive = true;
    void resolveUserId().then((id) => {
      if (alive) setResolved(id);
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  useEffect(() => {
    if (answer === undefined || answer === null || pathname === COACH_PORTAL_PATH) return;
    if (typeof window === "undefined") return;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(() => {
        void loadCronosBottomSheet();
      }, { timeout: 2000 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const timer = window.setTimeout(() => {
      void loadCronosBottomSheet();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [answer, pathname]);

  const initialContext =
    pathname === WORKOUT_PATH && session !== null ? session.title : null;

  if (isEditorImmersive) return null;
  if (answer === undefined || answer === null) return null;
  if (pathname === COACH_PORTAL_PATH) return null;

  return (
    <>
      <button
        type="button"
        className={[
          "fixed right-3.5 sm:right-5 z-[55]",
          "bottom-[calc(env(safe-area-inset-bottom,0px)+80px)]",
          "h-11 w-11 rounded-full flex items-center justify-center",
          "bg-[#141416]/92 border border-white/[0.12] backdrop-blur-2xl",
          "shadow-[0_8px_24px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.10)]",
          "active:scale-95 transition-transform duration-150 cursor-pointer",
          !reducedMotion ? "" : "animate-none",
        ]
          .filter(Boolean)
          .join(" ")}
        onMouseEnter={() => {
          void loadCronosBottomSheet();
        }}
        onTouchStart={() => {
          void loadCronosBottomSheet();
        }}
        onClick={() => setOpen(true)}
        aria-label={T.fabAriaLabel}
        title="Cronos IA"
        data-testid="coach-fab"
      >
        <span
          aria-hidden="true"
          className="text-base leading-none"
          style={{ color: ACCENT.base }}
        >
          ✦
        </span>
      </button>

      {open && (
        <Suspense fallback={null}>
          <LazyCronosBottomSheet
            open
            onClose={() => setOpen(false)}
            userId={answer}
            initialContext={initialContext}
          />
        </Suspense>
      )}
    </>
  );
}

async function resolveUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}
