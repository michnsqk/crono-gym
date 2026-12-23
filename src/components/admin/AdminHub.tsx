import { useMemo } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { Cpu, Dumbbell, Shield } from "lucide-react";
import type { WorkspaceOutletContext } from "@/App";
import { ACCENT, GLASS, RADIUS, STATUS, SURFACE, TEXT } from "@/design/tokens";
import { CRONOS_MACHINERY_EXERCISES } from "@/lib/catalog/machinerySeedExercises";
import { readCustomExercises } from "@/lib/catalog/customExercises";
import { useExerciseCatalog } from "@/hooks/useExerciseCatalog";
import { AnnouncementsManager } from "./sections/AnnouncementsManager";
import { StoreManager } from "./sections/StoreManager";
import { ClassesManager } from "./sections/ClassesManager";
import { UsersRolesManager } from "./sections/UsersRolesManager";
import { ExerciseRequestsManager } from "./sections/ExerciseRequestsManager";
import { OperationsRoiSection } from "./sections/OperationsRoiSection";
import { PwaQrShareCard } from "./sections/PwaQrShareCard";
import { MachineQrDownloadCard } from "./sections/MachineQrDownloadCard";
import { RewardsAdminSection } from "./sections/RewardsAdminSection";
import { LiveOccupancyCard } from "@/components/club/LiveOccupancyCard";
import { GymPlaylistCard } from "@/components/club/GymPlaylistCard";
import { getPrintableQrStations } from "@/services/gymOperationsService";

type AdminTab =
  | "avisos"
  | "clases"
  | "playlist"
  | "tienda"
  | "recompensas"
  | "operacion"
  | "qr"
  | "usuarios"
  | "ejercicios";

type AdminPillarId = "club" | "comercio" | "operacion" | "usuarios";

const PILLARS: {
  id: AdminPillarId;
  label: string;
  tabs: { value: AdminTab; label: string }[];
}[] = [
  {
    id: "club",
    label: "Club",
    tabs: [
      { value: "avisos", label: "Avisos" },
      { value: "clases", label: "Clases" },
      { value: "playlist", label: "Playlist BETA" },
    ],
  },
  {
    id: "comercio",
    label: "Comercio",
    tabs: [
      { value: "tienda", label: "Tienda" },
      { value: "recompensas", label: "Recompensas" },
    ],
  },
  {
    id: "operacion",
    label: "Operación",
    tabs: [
      { value: "operacion", label: "Aforo y ROI" },
      { value: "qr", label: "QR App y Máquinas" },
    ],
  },
  {
    id: "usuarios",
    label: "Usuarios",
    tabs: [
      { value: "usuarios", label: "Roles y Socios" },
      { value: "ejercicios", label: "Catálogo" },
    ],
  },
];

const VALID_TABS = new Set<AdminTab>([
  "avisos",
  "clases",
  "playlist",
  "tienda",
  "recompensas",
  "operacion",
  "qr",
  "usuarios",
  "ejercicios",
]);

export function AdminHub() {
  const outlet = useOutletContext<WorkspaceOutletContext | undefined>();
  const userId = outlet?.userId ?? null;
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") as AdminTab | null;
  const tab: AdminTab = rawTab && VALID_TABS.has(rawTab) ? rawTab : "avisos";

  const activePillar = useMemo(
    () => PILLARS.find((p) => p.tabs.some((t) => t.value === tab)) ?? PILLARS[0],
    [tab],
  );

  const selectTab = (next: AdminTab) => {
    setSearchParams(next === "avisos" ? {} : { tab: next }, { replace: true });
  };

  const { exercises: catalog } = useExerciseCatalog();
  const machineCount = getPrintableQrStations().length;
  const totalExercises = catalog.length > 0
    ? catalog.length
    : CRONOS_MACHINERY_EXERCISES.length + readCustomExercises().length;

  return (
    <main
      className="min-h-screen w-full max-w-full overflow-x-hidden px-4 pb-36 pt-4 text-white"
      style={{ backgroundColor: SURFACE.base }}
    >
      <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col space-y-5">
        <header className="flex min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: ACCENT.subtle, color: ACCENT.base }}
            >
              <Shield size={22} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg font-bold leading-tight text-white">Command Center · Admin</h1>
              <p className="text-xs" style={{ color: TEXT.secondary }}>
                Gestión del ecosistema Cronos
              </p>
            </div>
          </div>
        </header>

        {/* Tira Bento compacta de 3 KPIs rápidos del Ecosistema */}
        <div className="grid min-w-0 grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div
            className="flex min-w-0 flex-col justify-between rounded-2xl border p-3.5"
            style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: TEXT.secondary }}>
              <Cpu size={13} aria-hidden="true" className="shrink-0" /> Máquinas CG-EQP
            </span>
            <strong className="mt-1.5 font-mono text-base font-bold tabular-nums text-white">
              {machineCount}{" "}
              <span className="text-xs font-medium" style={{ color: TEXT.tertiary }}>
                equipos
              </span>
            </strong>
          </div>

          <div
            className="flex min-w-0 flex-col justify-between rounded-2xl border p-3.5"
            style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: TEXT.secondary }}>
              <Dumbbell size={13} aria-hidden="true" className="shrink-0" /> Catálogo Activo
            </span>
            <strong
              className="mt-1.5 font-mono text-base font-bold tabular-nums"
              style={{ color: STATUS.progression.text }}
            >
              {totalExercises}{" "}
              <span className="text-xs font-medium" style={{ color: TEXT.tertiary }}>
                ejercicios
              </span>
            </strong>
          </div>

          <div
            className="col-span-2 flex min-w-0 flex-col justify-between rounded-2xl border p-3.5 sm:col-span-1"
            style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: TEXT.secondary }}>
              <Shield size={13} aria-hidden="true" className="shrink-0" /> Nivel de Acceso
            </span>
            <strong className="mt-1.5 text-sm font-bold" style={{ color: ACCENT.text }}>
              Rol: Admin Pro
            </strong>
          </div>
        </div>

        {/* 4 pilares principales sin scroll ciego en móvil + sub-tabs contextuales */}
        <div className="space-y-2">
          <nav
            className="grid w-full min-w-0 grid-cols-4 gap-1.5 rounded-2xl border p-1.5"
            style={{
              backgroundColor: SURFACE.l1,
              borderColor: GLASS.border,
              borderRadius: RADIUS.surface,
            }}
            aria-label="Pilares de administración"
          >
            {PILLARS.map((pillar) => {
              const active = pillar.id === activePillar.id;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectTab(pillar.tabs[0].value)}
                  className="h-11 min-w-0 truncate rounded-xl px-2 text-xs font-semibold tracking-tight transition-transform active:scale-[0.98]"
                  style={{
                    backgroundColor: active ? ACCENT.base : "transparent",
                    color: active ? TEXT.onAccent : TEXT.secondary,
                  }}
                >
                  {pillar.label}
                </button>
              );
            })}
          </nav>

          <nav
            className="flex flex-wrap items-center gap-1.5"
            aria-label="Secciones de administración"
          >
            {activePillar.tabs.map((sub) => {
              const active = tab === sub.value;
              return (
                <button
                  key={sub.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectTab(sub.value)}
                  className="h-11 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-transform active:scale-[0.98]"
                  style={{
                    backgroundColor: active ? ACCENT.subtle : SURFACE.l2,
                    borderColor: active ? ACCENT.border : GLASS.border,
                    color: active ? ACCENT.text : TEXT.secondary,
                  }}
                >
                  {sub.label}
                </button>
              );
            })}
          </nav>
        </div>

        <section className="min-w-0 w-full max-w-full">
          {tab === "avisos" && <AnnouncementsManager />}
          {tab === "tienda" && <StoreManager />}
          {tab === "clases" && <ClassesManager />}
          {tab === "usuarios" && <UsersRolesManager />}
          {tab === "ejercicios" && <ExerciseRequestsManager />}
          {tab === "operacion" && (
            <div className="space-y-4">
              <LiveOccupancyCard />
              <OperationsRoiSection />
            </div>
          )}
          {tab === "recompensas" && <RewardsAdminSection />}
          {tab === "playlist" && <GymPlaylistCard userId={userId} mode="admin" />}
          {tab === "qr" && (
            <div className="min-w-0 w-full max-w-full space-y-4 pb-28">
              <PwaQrShareCard />
              <MachineQrDownloadCard />
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
