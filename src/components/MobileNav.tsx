import { useLocation, useNavigate } from "react-router-dom";
import {
  Dumbbell,
  Home,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useActiveSession } from "@/context/ActiveSessionContext";
import { useImmersiveEditorActive } from "@/components/shell/immersiveEditorStore";
import {
  ACCENT,
  GLASS,
  MOTION,
  RADIUS,
  SCRIM,
  SPACE,
  SURFACE,
  TEXT,
  Z_INDEX,
} from "@/design/tokens";
import { NAV_LABELS } from "@/lib/i18n";
import { hapticLight, hapticMedium } from "@/lib/pwa/haptics";
import {
  HOME_PATH,
  PROGRESS_PATH,
  RANGES_PATH,
  ROUTINES_PATH,
  TRAIN_PATH,
} from "@/components/shell/navItems";

type NavItem = {
  id: string;
  path: string;
  label: string;
  ariaLabel: string;
  icon: typeof Home;
  primary?: boolean;
};

const NAV_ITEMS: readonly NavItem[] = [
  { id: "home", path: HOME_PATH, label: NAV_LABELS.home, ariaLabel: NAV_LABELS.home, icon: Home },
  { id: "routines", path: ROUTINES_PATH, label: NAV_LABELS.routines, ariaLabel: NAV_LABELS.routines, icon: Dumbbell },
  { id: "train", path: TRAIN_PATH, label: NAV_LABELS.train, ariaLabel: NAV_LABELS.train, icon: Zap, primary: true },
  { id: "progress", path: PROGRESS_PATH, label: NAV_LABELS.progress, ariaLabel: NAV_LABELS.progress, icon: TrendingUp },
];

function isActivePath(pathname: string, itemPath: string) {
  return pathname === itemPath || pathname.startsWith(itemPath + "/");
}

export function MobileNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useActiveSession();
  const isEditorImmersive = useImmersiveEditorActive();

  const pathname = location.pathname;

  if (isEditorImmersive) return null;

  const go = (path: string) => {
    hapticLight();
    navigate(path);
  };

  const handleTrain = () => {
    hapticMedium();
    if (session) {
      navigate(TRAIN_PATH);
    } else {
      navigate(ROUTINES_PATH);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        bottom: 0,
        insetInline: 0,
        zIndex: Z_INDEX.nav ?? 40,
        pointerEvents: "none",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
      className="md:hidden"
    >
      <nav
        aria-label="Navegación principal"
        style={{ pointerEvents: "auto", marginInline: SPACE.md, marginBottom: SPACE.sm }}
      >
        <div
          className="backdrop-blur-xl"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-around",
            borderRadius: RADIUS.pill,
            padding: `${SPACE.xs} ${SPACE.md}`,
            backgroundColor: SCRIM.overlay,
            borderTop: `1px solid ${GLASS.border}`,
            boxShadow: GLASS.shadow,
          }}
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.path === HOME_PATH
                ? pathname === "/" || isActivePath(pathname, HOME_PATH)
                : item.path === PROGRESS_PATH
                  ? pathname === PROGRESS_PATH ||
                    pathname === RANGES_PATH ||
                    pathname.startsWith(RANGES_PATH + "/")
                  : isActivePath(pathname, item.path);
            const Icon = item.icon;
            if (item.primary) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={handleTrain}
                  aria-label={session ? NAV_LABELS.continueTraining : NAV_LABELS.train}
                  className="shrink-0 transition-transform active:scale-[0.98]"
                  style={{
                    position: "relative",
                    top: -16,
                    height: 54,
                    width: 54,
                    borderRadius: RADIUS.pill,
                    border: `2px solid ${SURFACE.base}`,
                    background: ACCENT.base,
                    color: TEXT.onAccent,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: `0 8px 24px ${ACCENT.glow}`,
                    cursor: "pointer",
                  }}
                >
                  <Zap size={22} aria-hidden="true" fill="currentColor" />
                  {session && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full animate-pulse"
                      style={{
                        backgroundColor: TEXT.primary,
                        boxShadow: `0 0 0 2px ${SURFACE.base}`,
                      }}
                    />
                  )}
                </button>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.path)}
                aria-current={active ? "page" : undefined}
                aria-label={item.ariaLabel}
                className="flex-1 min-w-0 text-xs transition-transform active:scale-[0.98]"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  minHeight: MOTION.minTouchTarget,
                  padding: `${SPACE.xs} 2px`,
                  color: active ? ACCENT.base : TEXT.tertiary,
                  fontWeight: active ? 600 : 400,
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                <Icon size={20} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
