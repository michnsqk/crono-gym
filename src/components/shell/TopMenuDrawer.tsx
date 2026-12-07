/**
 * TopMenuDrawer.tsx — Submenú Bottom Sheet estilo iOS 18 (Apple HIG OLED)
 * con acceso unificado a Mi Perfil, Rutinas, Tienda y Clases, Rangos Anatómicos,
 * Guía Rápida, Ajustes, Modo Avanzado y Cerrar sesión.
 */

import { useEffect, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Award,
  BookOpen,
  ChevronRight,
  Layers,
  LogOut,
  Settings,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { supabase } from "@lib/supabase";
import { UserAvatar } from "@/components/common/UserAvatar";
import { useAuth } from "@/context/AuthContext";
import { ACCENT, GLASS, MOTION, SCRIM, SURFACE, TEXT, Z_INDEX } from "@/design/tokens";
import { useAdvancedMode } from "@/hooks/useAdvancedMode";
import { usePermissions } from "@/hooks/usePermissions";
import { PROFILE_PATH, RANGES_PATH, ROUTINES_PATH } from "@/components/shell/navItems";

interface TopMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  displayName?: string | null;
  onOpenStore?: () => void;
  onOpenTour?: () => void;
}

export function TopMenuDrawer({
  open,
  onClose,
  displayName,
  onOpenStore,
  onOpenTour,
}: TopMenuDrawerProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [advancedMode, setAdvancedMode] = useAdvancedMode();
  const permissions = usePermissions();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const resolvedName =
    (displayName ?? user?.displayName ?? user?.email?.split("@")[0] ?? "Atleta Cronos").trim() ||
    "Atleta Cronos";

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Ignore offline/network signOut errors.
    }
    onClose();
    navigate("/");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menú principal"
      onClick={onClose}
      className="fixed inset-0 flex items-end justify-center backdrop-blur-xl"
      style={{
        zIndex: Z_INDEX.modal,
        backgroundColor: SCRIM.overlay,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl border-t px-4 pt-3 shadow-2xl"
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.border,
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)",
          transition: `transform ${MOTION.normal} ${MOTION.easeOut}`,
        }}
      >
        {/* Drag Handle */}
        <div className="mb-3 flex justify-center" aria-hidden="true">
          <div
            className="h-1 w-10 rounded-full"
            style={{ backgroundColor: GLASS.borderStrong }}
          />
        </div>

        {/* Encabezado del usuario -> Mi Perfil */}
        <div
          className="flex items-center justify-between gap-2 border-b pb-3"
          style={{ borderColor: GLASS.border }}
        >
          <button
            type="button"
            onClick={() => go(PROFILE_PATH)}
            aria-label="Ver mi perfil"
            className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left transition-transform active:scale-[0.98]"
          >
            <UserAvatar name={resolvedName} size={42} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold tracking-tight" style={{ color: TEXT.primary }}>
                {resolvedName}
              </p>
              <p className="truncate text-xs" style={{ color: TEXT.secondary }}>
                Ver mi perfil
              </p>
            </div>
            <ChevronRight size={16} aria-hidden="true" style={{ color: TEXT.tertiary }} />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: SURFACE.l2,
              borderColor: GLASS.border,
              color: TEXT.secondary,
            }}
          >
            <X size={17} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {/* Lista plana estilo Ajustes iOS (cero tarjetas anidadas) */}
        <nav className="mt-2 flex flex-col" aria-label="Accesos secundarios">
          <MenuRow
            icon={<Layers size={16} strokeWidth={2} />}
            label="Rutinas"
            subtitle="Tus planes, días y catálogo"
            onClick={() => go(ROUTINES_PATH)}
          />
          <MenuRow
            icon={<ShoppingBag size={16} strokeWidth={2} />}
            label="Tienda y Clases"
            subtitle="Suplementos, reservas y recompensas"
            onClick={() => {
              onClose();
              onOpenStore?.();
            }}
          />
          <MenuRow
            icon={<Award size={16} strokeWidth={2} />}
            label="Rangos Anatómicos"
            subtitle="Fuerza y volumen por músculo"
            onClick={() => go(RANGES_PATH)}
          />
          {onOpenTour && (
            <MenuRow
              icon={<BookOpen size={16} strokeWidth={2} />}
              label="Guía Rápida"
              subtitle="Recorrido del sistema Cronos"
              onClick={() => {
                onClose();
                onOpenTour();
              }}
            />
          )}
          <MenuRow
            icon={<Settings size={16} strokeWidth={2} />}
            label="Ajustes"
            subtitle="Unidades, barra, discos y preferencias"
            onClick={() => go(`${PROFILE_PATH}?tab=preferences`)}
          />

          <div
            className="flex min-h-12 items-center justify-between gap-3 border-b py-2.5"
            style={{ borderColor: GLASS.border }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  backgroundColor: SURFACE.l2,
                  borderColor: GLASS.border,
                  color: TEXT.secondary,
                }}
              >
                <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium" style={{ color: TEXT.primary }}>
                  Modo Avanzado
                </p>
                <p className="truncate text-xs text-zinc-400">
                  MEV/MAV y Arquitecto
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={advancedMode}
              aria-label="Modo Avanzado"
              onClick={() => setAdvancedMode(!advancedMode)}
              className="h-8 w-12 shrink-0 rounded-full p-1 transition-colors"
              style={{
                backgroundColor: advancedMode ? ACCENT.base : SURFACE.l2,
              }}
            >
              <span
                className="block h-6 w-6 rounded-full shadow-sm transition-transform"
                style={{
                  backgroundColor: TEXT.primary,
                  transform: advancedMode ? "translateX(16px)" : "translateX(0px)",
                }}
              />
            </button>
          </div>

          {permissions.canAccessCoach && (
            <MenuRow
              icon={<Sparkles size={16} strokeWidth={2} />}
              label="Portal Coach"
              subtitle="Expedientes y revisiones de técnica"
              accentTone
              onClick={() => go("/coach/portal")}
            />
          )}
          {permissions.canAccessAdmin && (
            <MenuRow
              icon={<Shield size={16} strokeWidth={2} />}
              label="Panel Admin"
              subtitle="Operación del gimnasio y QR"
              accentTone
              onClick={() => go("/admin")}
            />
          )}
        </nav>

        {/* Acción separada para Cerrar sesión */}
        <div className="mt-4 pt-2">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border text-sm font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: ACCENT.subtle,
              borderColor: ACCENT.border,
              color: ACCENT.base,
            }}
          >
            <LogOut size={16} aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function MenuRow({
  icon,
  label,
  subtitle,
  accentTone = false,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  subtitle: string;
  accentTone?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-12 w-full items-center gap-3 border-b py-2.5 text-left transition-transform active:scale-[0.98]"
      style={{ borderColor: GLASS.border }}
    >
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
        style={{
          backgroundColor: accentTone ? ACCENT.subtle : SURFACE.l2,
          borderColor: accentTone ? ACCENT.border : GLASS.border,
          color: accentTone ? ACCENT.base : TEXT.secondary,
        }}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium tracking-tight" style={{ color: TEXT.primary }}>
          {label}
        </p>
        <p className="truncate text-xs text-zinc-400">{subtitle}</p>
      </div>
      <ChevronRight size={15} strokeWidth={2} aria-hidden="true" style={{ color: TEXT.tertiary }} />
    </button>
  );
}
