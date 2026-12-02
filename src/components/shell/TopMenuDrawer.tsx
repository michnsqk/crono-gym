import { useEffect, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Award,
  BookOpen,
  ChevronRight,
  Scale,
  Settings,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useAdvancedMode } from "@/hooks/useAdvancedMode";
import { usePermissions } from "@/hooks/usePermissions";
import { PROFILE_PATH, RANGES_PATH } from "@/components/shell/navItems";

interface TopMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenStore?: () => void;
  onOpenTour?: () => void;
}

export function TopMenuDrawer({
  open,
  onClose,
  onOpenStore,
  onOpenTour,
}: TopMenuDrawerProps) {
  const navigate = useNavigate();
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

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menú principal"
      onClick={onClose}
      className="fixed inset-0 z-[90] flex justify-end bg-black/72 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="cronos-drawer-transition flex h-full w-full max-w-[320px] flex-col overflow-y-auto border-l border-white/[0.10] bg-[#141416]/95 px-4 shadow-[-16px_0_48px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 16px)",
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)",
        }}
      >
        {/* iOS 18 Sheet Header */}
        <div className="flex items-center justify-between px-1 pb-4">
          <span className="text-[19px] font-bold tracking-tight text-white">
            Menú
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.06] text-zinc-300 transition-transform duration-150 active:scale-95"
          >
            <X size={17} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-5" aria-label="Accesos secundarios">
          {/* Grupo 1: Cuenta y Biometría */}
          <SettingsGroup title="Cuenta y Biometría">
            <SettingsRow
              icon={<User size={16} strokeWidth={2} />}
              iconTone="neutral"
              label="Mi Perfil"
              subtitle="Cuenta, nombre y avatar"
              onClick={() => go(PROFILE_PATH)}
            />
            <SettingsRow
              icon={<Scale size={16} strokeWidth={2} />}
              iconTone="crimson"
              label="Biometría y Metas"
              subtitle="Peso mensual, calorías y medidas"
              onClick={() => go(`${PROFILE_PATH}?tab=biometric`)}
            />
            <SettingsRow
              icon={<Settings size={16} strokeWidth={2} />}
              iconTone="neutral"
              label="Ajustes y Gimnasio"
              subtitle="Unidades, barra, discos y datos"
              onClick={() => go(`${PROFILE_PATH}?tab=preferences`)}
              last
            />
          </SettingsGroup>

          {/* Grupo 2: Club y Progreso */}
          <SettingsGroup title="Club y Progreso">
            <SettingsRow
              icon={<ShoppingBag size={16} strokeWidth={2} />}
              iconTone="crimson"
              label="Tienda y Clases"
              subtitle="Suplementos y reservas del club"
              onClick={() => {
                onClose();
                onOpenStore?.();
              }}
            />
            <SettingsRow
              icon={<Award size={16} strokeWidth={2} />}
              iconTone="neutral"
              label="Rangos Anatómicos"
              subtitle="Fuerza y volumen por músculo"
              onClick={() => go(RANGES_PATH)}
              last={!onOpenTour}
            />
            {onOpenTour && (
              <SettingsRow
                icon={<BookOpen size={16} strokeWidth={2} />}
                iconTone="neutral"
                label="Guía Rápida"
                onClick={() => {
                  onClose();
                  onOpenTour();
                }}
                last
              />
            )}
          </SettingsGroup>

          {/* Grupo 3: Preferencias */}
          <SettingsGroup title="Preferencias">
            <div className="flex min-h-[54px] items-center justify-between gap-3 px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-white/[0.08] bg-white/[0.06] text-zinc-200">
                  <SlidersHorizontal size={15} strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-medium tracking-tight text-white">
                    Modo Avanzado
                  </div>
                  <div className="truncate text-[11px] text-zinc-400">
                    MEV/MAV y Arquitecto
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={advancedMode}
                aria-label="Modo Avanzado"
                onClick={() => setAdvancedMode(!advancedMode)}
                className="h-[30px] w-[50px] shrink-0 rounded-full p-[3px] transition-colors duration-200"
                style={{
                  backgroundColor: advancedMode ? "#FF3B30" : "rgba(255, 255, 255, 0.14)",
                }}
              >
                <span
                  className="block h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200"
                  style={{
                    transform: advancedMode ? "translateX(20px)" : "translateX(0px)",
                  }}
                />
              </button>
            </div>
          </SettingsGroup>

          {/* Grupo 4: Coach / Admin (solo con permisos) */}
          {(permissions.canAccessCoach || permissions.canAccessAdmin) && (
            <SettingsGroup title="Gestión">
              {permissions.canAccessCoach && (
                <SettingsRow
                  icon={<Sparkles size={16} strokeWidth={2} />}
                  iconTone="crimson"
                  label="Portal Coach"
                  onClick={() => go("/coach/portal")}
                  last={!permissions.canAccessAdmin}
                />
              )}
              {permissions.canAccessAdmin && (
                <SettingsRow
                  icon={<Shield size={16} strokeWidth={2} />}
                  iconTone="crimson"
                  label="Panel Admin"
                  onClick={() => go("/admin")}
                  last
                />
              )}
            </SettingsGroup>
          )}
        </nav>
      </div>
    </div>
  );
}

function SettingsGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="m-0 px-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-zinc-500">
        {title}
      </h2>
      <div className="overflow-hidden rounded-[16px] border border-white/[0.08] bg-[#1C1C20]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
        {children}
      </div>
    </section>
  );
}

function SettingsRow({
  icon,
  iconTone,
  label,
  subtitle,
  onClick,
  last = false,
}: {
  icon: ReactNode;
  iconTone: "crimson" | "neutral";
  label: string;
  subtitle?: string;
  onClick: () => void;
  last?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex min-h-[50px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-white/[0.04] active:bg-white/[0.07]"
    >
      <span
        aria-hidden="true"
        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border ${
          iconTone === "crimson"
            ? "border-[#FF3B30]/25 bg-[#FF3B30]/15 text-[#FF453A]"
            : "border-white/[0.08] bg-white/[0.06] text-zinc-200"
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium tracking-tight text-white">
          {label}
        </span>
        {subtitle && (
          <span className="mt-0.5 block truncate text-[11px] text-zinc-400">
            {subtitle}
          </span>
        )}
      </span>
      <ChevronRight
        size={16}
        strokeWidth={2}
        className="shrink-0 text-zinc-500 transition-transform duration-150 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
      {!last && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 left-[56px] bg-white/[0.09]"
          style={{ height: "0.5px" }}
        />
      )}
    </button>
  );
}
