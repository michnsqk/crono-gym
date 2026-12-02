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
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ACCENT, TEXT } from "@/design/tokens";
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

  if (answer === undefined || answer === null) return null;
  if (pathname === COACH_PORTAL_PATH) return null;

  return (
    <>
      <button
        type="button"
        className={[
          "fixed right-3.5 sm:right-5 z-[55]",
          "bottom-[calc(env(safe-area-inset-bottom,0px)+82px)]",
          "bg-[#141416]/92 border border-white/[0.12] backdrop-blur-2xl",
          "rounded-full pl-2 pr-3.5 h-10 sm:h-11 flex items-center gap-2",
          "shadow-[0_10px_28px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)]",
          "active:scale-[0.96] transition-transform duration-150 cursor-pointer",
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
        data-testid="coach-fab"
      >
        <span
          aria-hidden="true"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs"
          style={{
            background: "rgba(255, 59, 48, 0.16)",
            border: "1px solid rgba(255, 59, 48, 0.28)",
            color: ACCENT.base,
          }}
        >
          ✦
        </span>
        <span
          className="text-[13px] font-semibold leading-none tracking-tight"
          style={{ color: TEXT.primary }}
        >
          Cronos IA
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
