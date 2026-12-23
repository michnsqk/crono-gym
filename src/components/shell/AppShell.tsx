/**
 * AppShell.tsx — the chrome every route renders inside.
 *
 * Composition only. No data fetching, no auth, no workout logic: this component's
 * whole job is to own the space the chrome occupies, so that content can never be
 * trapped underneath it.
 *
 * The padding lives in CSS (`.cronos-shell`) rather than in a style prop because
 * part of it is responsive -- at desktop width the bottom bar is replaced by a
 * side nav -- and inline styles cannot express a media query. The numbers both
 * sides need, the navigation's height and the nav's width, are published here as
 * custom properties so the stylesheet and the components cannot disagree about
 * them.
 */

import { useEffect, type CSSProperties } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { GLASS, SURFACE, TEXT } from "@/design/tokens";
import { useActiveSession } from "@/context/ActiveSessionContext";
import { useAuth } from "@/context/AuthContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { usePwaUpdateVault } from "@/services/pwaUpdateVault";
import { BottomNav } from "./BottomNav";
import { MobileNav } from "../MobileNav";
import { ActiveWorkoutPill } from "./ActiveWorkoutPill";
import { CoachFloatingButton } from "../coach/CoachFloatingButton";
import { BrowserChromeHideBanner } from "../pwa/BrowserChromeHideBanner";
import { SideNav } from "../nav/SideNav";
import { SIDE_NAV_COLLAPSED_WIDTH, SIDE_NAV_WIDTH } from "./navItems";
import { useSideNavCollapsed } from "./useSideNavCollapsed";

/**
 * Content height of the bottom navigation, in px, excluding the safe-area inset.
 *
 * Exported because three things have to agree on it: the shell's bottom padding,
 * the navigation's own height, and the pill's offset above it. Duplicating the
 * number in three stylesheets is how content ends up permanently half-hidden
 * behind the navigation.
 */
export const NAV_CONTENT_HEIGHT = 56;

/**
 * Widths of the desktop side nav, re-exported from `navItems.ts`, which is where the
 * numbers are decided: the shell pads the content by one of them and `SideNav`
 * occupies the other, so a nav importing its own width from the component that renders
 * it would close an import cycle. The re-export keeps the names available from the
 * shell for existing callers.
 */
export { SIDE_NAV_WIDTH, SIDE_NAV_COLLAPSED_WIDTH } from "./navItems";

/** Gap between the navigation and the active-session pill, in px. */
export const PILL_GAP = 8;

export function AppShell() {
  const { pathname, search, key: locationKey } = useLocation();
  const reducedMotion = useReducedMotion();
  const { isActive } = useActiveSession();
  const { user } = useAuth();
  const { collapsed, toggle } = useSideNavCollapsed();
  const { updateReady, applySafeUpdate } = usePwaUpdateVault();

  // Disable native browser scroll restoration so returning to a tab always opens at the top.
  useEffect(() => {
    if (typeof window !== "undefined" && "scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  // Always start every page visit at the very top (y = 0) without touching active workout/routine data.
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname, search, locationKey]);

  // Immersive mode: hide chrome on /entrenar while active, and for guest QR machine scans / PWA install.
  const isImmersive =
    (pathname === "/entrenar" && isActive) ||
    pathname === "/instalar" ||
    ((pathname.startsWith("/maquina/") || pathname.startsWith("/rutina/")) && !user);

  // Remount non-active-workout routes cleanly on navigation so each page opens in its initial state,
  // while keeping /entrenar mounted intact whenever an active workout session is running.
  const routeKey = pathname === "/entrenar" && isActive ? pathname : `${pathname}:${locationKey}`;

  return (
    <div
      className={`cronos-shell${isActive ? " cronos-dock--active" : ""}${isImmersive ? " cronos-shell--immersive" : ""}`}
      style={
        {
          backgroundColor: SURFACE.base,
          // Read by the stylesheet for the shell's own padding. Set here because
          // this is the only place the navigation height and the nav width are decided.
          "--cronos-nav-height": `${NAV_CONTENT_HEIGHT}px`,
          "--cronos-nav-width": `${collapsed ? SIDE_NAV_COLLAPSED_WIDTH : SIDE_NAV_WIDTH}px`,
        } as CSSProperties
      }
    >
       <div
        key={routeKey}
        className={`cronos-route${reducedMotion ? "" : " cronos-route--animate"} pb-[calc(8rem+env(safe-area-inset-bottom,0px))] md:pb-0${isImmersive ? " !pb-0" : ""}`}
      >
        <BrowserChromeHideBanner />
        <Outlet />
      </div>

      {updateReady && (
        <div
          className="fixed left-1/2 top-3 z-50 -translate-x-1/2"
          role="status"
          aria-live="polite"
        >
          <button
            type="button"
            onClick={() => void applySafeUpdate()}
            className="h-11 rounded-full border px-4 text-xs font-semibold shadow-lg transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: SURFACE.l1,
              borderColor: GLASS.borderStrong,
              color: TEXT.primary,
            }}
          >
            Actualización lista · Aplicar sin perder tu sesión
          </button>
        </div>
      )}

      {!isImmersive && (
        <>
          <SideNav collapsed={collapsed} onToggleCollapsed={toggle} />
          {user && (
            <>
              <div className="hidden md:block">
                <BottomNav />
              </div>
              <div className="hidden md:block">
                <ActiveWorkoutPill />
              </div>
            </>
          )}
          <div className="hidden md:block">
            <CoachFloatingButton />
          </div>
          <MobileNav />
        </>
      )}
    </div>
  );
}