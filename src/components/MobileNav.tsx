import { useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  Zap,
  TrendingUp,
} from "lucide-react";
import { useActiveSession } from "@/context/ActiveSessionContext";
import {
  ACCENT,
  MOTION,
  RADIUS,
  SURFACE,
  TEXT,
  Z_INDEX,
} from "@/design/tokens";
import { NAV_LABELS } from "@/lib/i18n";
import {
  HOME_PATH,
  ROUTINES_PATH,
  TRAIN_PATH,
  PROGRESS_PATH,
  RANGES_PATH,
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
  { id: "routines", path: ROUTINES_PATH, label: NAV_LABELS.routines, ariaLabel: NAV_LABELS.routines, icon: Zap, primary: true },
  { id: "progress", path: PROGRESS_PATH, label: NAV_LABELS.progress, ariaLabel: NAV_LABELS.progress, icon: TrendingUp },
];

function isActivePath(pathname: string, itemPath: string) {
  return pathname === itemPath || pathname.startsWith(itemPath + "/");
}

export function MobileNav() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session } = useActiveSession();

  const pathname = location.pathname;

  const go = (path: string) => {
    navigate(path);
  };

  const handleTrain = () => {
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
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        paddingInline: 16,
      }}
      className="md:hidden"
    >
      <nav
        aria-label="Navegación principal"
        style={{
          pointerEvents: "auto",
          maxWidth: 332,
          marginInline: "auto",
          marginBottom: 12,
        }}
      >
        <div
          className="backdrop-blur-2xl"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "center",
            gap: 8,
            borderRadius: RADIUS.pill,
            padding: "6px 8px",
            background: "rgba(18, 18, 20, 0.86)",
            border: "1px solid rgba(255, 255, 255, 0.11)",
            boxShadow:
              "0 14px 36px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
          }}
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.path === PROGRESS_PATH
                ? pathname === PROGRESS_PATH ||
                  pathname === RANGES_PATH ||
                  pathname.startsWith(RANGES_PATH + "/")
                : isActivePath(pathname, item.path);
            const Icon = item.icon;
            if (item.primary) {
              const trainActive =
                pathname === ROUTINES_PATH ||
                pathname.startsWith(ROUTINES_PATH + "/") ||
                pathname === TRAIN_PATH;
              return (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    paddingInline: 4,
                  }}
                >
                  <button
                    type="button"
                    onClick={handleTrain}
                    aria-label={session ? NAV_LABELS.continueTraining : NAV_LABELS.train}
                    aria-current={trainActive ? "page" : undefined}
                    className="transition-transform duration-150 active:scale-95"
                    style={{
                      position: "relative",
                      top: -10,
                      marginBottom: -10,
                      height: 52,
                      width: 52,
                      borderRadius: RADIUS.pill,
                      border: `3px solid ${SURFACE.base}`,
                      background: "linear-gradient(180deg, #FF4D42 0%, #E0281E 100%)",
                      color: TEXT.onAccent,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow:
                        "0 10px 24px rgba(255, 59, 48, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.28)",
                      cursor: "pointer",
                    }}
                  >
                    <Zap size={22} aria-hidden="true" fill="currentColor" strokeWidth={2} />
                    {session && (
                      <span
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          top: 1,
                          right: 1,
                          width: 10,
                          height: 10,
                          borderRadius: RADIUS.pill,
                          background: "#30D158",
                          border: "2px solid #000000",
                        }}
                      />
                    )}
                  </button>
                </div>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.path)}
                aria-current={active ? "page" : undefined}
                className="text-[10px] transition-all duration-150 active:scale-95"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                  minHeight: MOTION.minTouchTarget,
                  borderRadius: RADIUS.pill,
                  padding: "6px 12px",
                  color: active ? TEXT.primary : TEXT.tertiary,
                  fontWeight: active ? 600 : 500,
                  letterSpacing: "0.01em",
                  background: active ? "rgba(255, 255, 255, 0.08)" : "transparent",
                  border: active
                    ? "1px solid rgba(255, 255, 255, 0.08)"
                    : "1px solid transparent",
                  cursor: "pointer",
                }}
              >
                <Icon
                  size={19}
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden="true"
                  style={{ color: active ? ACCENT.base : "currentColor" }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
