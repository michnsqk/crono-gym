import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { Plus, AlertCircle, Loader2, ChevronRight, Compass, Dumbbell, Sparkles } from "lucide-react";
import { BiomechanicalGripStanceModal } from "@/components/workout/BiomechanicalGripStanceModal";
import { GymMachinesAtlasModal } from "@/components/workout/GymMachinesAtlasModal";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import type { WorkspaceOutletContext } from "@/App";
import { GlassButton } from "@/components/ui/GlassButton";
import { GlassCard } from "@/components/ui/GlassCard";
import { useRoutines } from "@/hooks/useGymData";
import type { RoutineWithExercises } from "@/hooks/useGymData";
import { useProfile } from "@/hooks/useProfile";
import { ShareRoutineModal } from "./ShareRoutineModal";
import { useActiveSession } from "@/context/ActiveSessionContext";
import { TRAIN_PATH } from "@/components/shell/navItems";
import { supabase } from "@lib/supabase";
import { saveRoutine, flushSave, duplicateRoutine } from "@/lib/routines/saveRoutine";
import { RoutineCard } from "./RoutineCard";
import { RoutineEditor } from "./RoutineEditor";
import { draftFromRoutine, displayDayLabel } from "@/lib/routines/routineDayModel";
import type { SaveResult } from "@/lib/routines/saveRoutine";
import { ACCENT, DANGER, GLASS, MOTION, RADIUS, SCRIM, SPACE, SURFACE, TEXT, TYPE, Z_INDEX } from "@/design/tokens";

const LazyCronosBottomSheet = lazy(() =>
  import("@/components/coach/CronosBottomSheet").then((m) => ({ default: m.CronosBottomSheet })),
);
import { hapticLight } from "@/lib/haptics";
import { ROUTINES_UI_LABELS, translateBodyPart, translateTarget } from "@/lib/i18n";
import { coachEcosystemService, sanitizeCoachName } from "@/lib/coach/coachEcosystemService";
import { DayZeroAssistant } from "./DayZeroAssistant";
import { RoutineArchitectPanel } from "@/components/routines/RoutineArchitectPanel";
import { RoutineCreationSubmenu } from "@/components/routines/RoutineCreationSubmenu";
import { useAdvancedMode } from "@/hooks/useAdvancedMode";
import { useCatalogOverridesVersion } from "@/hooks/useCatalogOverrides";
import { dayZeroDraft, dayZeroRoutineRow, type DayZeroPlan } from "@/lib/routines/dayZeroPlan";

type RoutineTab = "mine" | "catalog";
type RoutineWithMode = RoutineWithExercises & {
  routineMode: "single" | "weekly" | "legacy";
  is_favorite?: boolean;
};

type CatalogTemplate = {
  id: string;
  title: string;
  description: string | null;
  level: string;
  goal: string | null;
  category: string | null;
  remote: boolean;
  days: number;
  exercises: number;
};
const TAB_OPTIONS = [
  { value: "mine", label: ROUTINES_UI_LABELS.tabMine },
  { value: "catalog", label: "Catálogo Cronos" },
] as const;

export function RoutinesPage() {
  const { userId } = useOutletContext<WorkspaceOutletContext>();
  const { routines, loading, error, refresh, upsertLocalRoutine } = useRoutines(userId);
  const { profile } = useProfile(userId);
  const [sharingRoutine, setSharingRoutine] = useState<RoutineWithMode | null>(null);
  // A coach's rename has to reach the list without a reload; the revision is what
  // makes the cards read the names again.
  const catalogRevision = useCatalogOverridesVersion();
  const [dayPickerRoutine, setDayPickerRoutine] = useState<RoutineWithMode | null>(null);
  const [sessionConflict, setSessionConflict] = useState<{
    routineId: string | null;
    title: string;
    dayLabel?: string | null;
  } | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "error" | "warning" | "info" } | null>(null);
  const [tab, setTab] = useState<RoutineTab>("mine");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<RoutineWithMode | null>(null);
  const [catalog, setCatalog] = useState<CatalogTemplate[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [cloningTemplate, setCloningTemplate] = useState<string | null>(null);
  const [catalogLevel, setCatalogLevel] = useState<"all" | "beginner" | "intermediate" | "advanced">("all");
  const [vipOffer, setVipOffer] = useState<{ coachId: string; coachUserId: string; coachName: string; priceMxn: number; billingCycle: string; benefits: string[] } | null>(null);
  const [vipRequestStatus, setVipRequestStatus] = useState<string | null>(null);
  const [advancedMode] = useAdvancedMode();
  const [simpleQuickOpen, setSimpleQuickOpen] = useState(false);
  const [biomechanicsOpen, setBiomechanicsOpen] = useState(false);
  const [coachOpen, setCoachOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const qrMachineParam = searchParams.get("machine");
  const [machinesAtlasOpen, setMachinesAtlasOpen] = useState(() => Boolean(qrMachineParam));
  const [initialMachineId, setInitialMachineId] = useState<string | null>(() => qrMachineParam);

  useEffect(() => {
    if (qrMachineParam) {
      setInitialMachineId(qrMachineParam);
      setMachinesAtlasOpen(true);
    }
  }, [qrMachineParam]);
  const { isActive, start, session, discardRecoverableDraft } = useActiveSession();
  const navigate = useNavigate();

  const showToast = useCallback((message: string, type: "error" | "warning" | "info" = "info") => {
    hapticLight();
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data: coach } = await (supabase as any)
        .from("coaches")
        .select("id,user_id,display_name")
        .eq("is_active", true)
        .eq("is_available", true)
        .limit(1)
        .maybeSingle();
      if (!coach) return;
      const offer = await coachEcosystemService.loadOffer(coach.user_id);
      const { data: request } = await (supabase as any)
        .from("coach_session_requests")
        .select("status")
        .eq("athlete_id", userId)
        .eq("coach_id", coach.id)
        .in("status", ["pending", "active"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!active) return;
      setVipOffer({
        coachId: coach.id,
        coachUserId: coach.user_id,
        coachName: sanitizeCoachName(coach.display_name),
        priceMxn: offer.priceMxn,
        billingCycle: offer.billingCycle,
        benefits: offer.benefits,
      });
      setVipRequestStatus(request?.status === "pending" ? "pending_cash_payment" : request?.status ?? null);
    })();
    return () => { active = false; };
  }, [userId]);

  const requestVip = useCallback(async () => {
    if (!userId || !vipOffer) return;
    try {
      await coachEcosystemService.createCashRequest(userId, vipOffer.coachId);
    } catch {
      showToast("No se pudo enviar la solicitud.", "error");
      return;
    }
    setVipRequestStatus("pending_cash_payment");
    showToast("Solicitud enviada · paga en efectivo directamente con tu Coach en el gym.");
  }, [showToast, userId, vipOffer]);

  useEffect(() => {
    if (tab !== "catalog") return;
    let cancelled = false;
    setCatalogLoading(true);
    setCatalogError(null);
    void coachEcosystemService.loadTemplates().then((templates) => {
        if (cancelled) return;
      setCatalog(templates.map((template) => ({ ...template, remote: true })));
        setCatalogLoading(false);
    }).catch(() => {
      if (!cancelled) {
        setCatalogError("No se pudo cargar el catálogo.");
        setCatalogLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  const cloneTemplate = useCallback(
    async (template: CatalogTemplate) => {
      if (!userId || cloningTemplate) return;
      setCloningTemplate(template.id);
      try {
        await coachEcosystemService.cloneTemplateForUser(template.id, userId);
      } catch {
        setCloningTemplate(null);
        showToast("No se pudo añadir la plantilla a tus rutinas.", "error");
        return;
      }
      setCloningTemplate(null);
      showToast("Plantilla añadida a tus rutinas.");
      await refresh();
      setTab("mine");
    },
    [cloningTemplate, refresh, showToast, userId],
  );
  const visibleCatalog = catalog.filter((template) => catalogLevel === "all" || template.level === catalogLevel);

  const routineRows = routines as RoutineWithMode[];
  const [routineTypeFilter, setRoutineTypeFilter] = useState<"all" | "single" | "weekly">("all");

  const summary = useMemo(
    () => ({
      total: routineRows.length,
      single: routineRows.filter((r) => r.routineMode === "single").length,
      weekly: routineRows.filter((r) => r.routineMode === "weekly").length,
      favorites: routineRows.filter((r) => Boolean(r.is_favorite)).length,
    }),
    [routineRows],
  );

  const visibleRoutineRows = useMemo(() => {
    if (routineTypeFilter === "all") return routineRows;
    return routineRows.filter((r) => r.routineMode === routineTypeFilter);
  }, [routineRows, routineTypeFilter]);

  const openNew = useCallback(() => {
    setEditingRoutine(null);
    setEditorOpen(true);
  }, []);
  const openEdit = useCallback((routine: RoutineWithMode) => {
    setEditingRoutine(routine);
    setEditorOpen(true);
  }, []);
  const openPlan = useCallback((_routine: RoutineWithMode) => {
    // Weekly planner removed pending the new planner component.
  }, []);

  const handleTrain = useCallback(
    async (routine: RoutineWithMode) => {
      // If there's already an active session, navigate to it directly
      if (isActive) {
        navigate(TRAIN_PATH);
        return;
      }
      const draft = draftFromRoutine(routine);
      if (draft.incomplete) {
        showToast("Esta rutina tiene días programados pero sin ejercicios. Edítala para añadir ejercicios.", "warning");
        return;
      }
      const trainingDays = draft.days.filter((d) => d.kind === "training");
      if (trainingDays.length === 0) {
        showToast("Esta rutina no tiene días de entrenamiento. Añade al menos un día con ejercicios.", "warning");
        return;
      }
      if (trainingDays.length > 1) {
        setDayPickerRoutine(routine);
        return;
      }
      const day = trainingDays[0];
      const planned = day.exercises.map((ex) => ({
        exercise: ex.exercise,
        target_sets: ex.target_sets,
        rest_seconds: ex.rest_seconds,
        rowId: ex.rowId ?? "",
        order_index: ex.order_index,
        target_reps_min: ex.target_reps_min,
        target_reps_max: ex.target_reps_max,
        dayIndex: day.weekday ?? day.order,
        dayLabel: day.label,
        groupId: ex.groupId,
      }));

      // Try to start the session, handling all failure cases
      let result = start({
        routine: { id: routine.id, title: routine.title },
        routineDayId: day.id,
        dayLabel: day.label || undefined,
        planned,
      });

      // If rehydrating is stuck, force reset and retry once
      if (!result.ok && result.reason === "rehydrating") {
        if (import.meta.env.DEV) {
          console.log("[handleTrain] rehydrating stuck, forcing reset and retrying");
        }
        // The context now has a safety timeout, but we can also try to trigger a retry
        // by calling start again after a brief moment - the rehydrating flag should clear
        await new Promise((r) => setTimeout(r, 100));
        result = start({
          routine: { id: routine.id, title: routine.title },
          routineDayId: day.id,
          dayLabel: day.label || undefined,
          planned,
        });
      }

      // If there's an active session (race condition), navigate to it
      if (!result.ok && result.reason === "active_session") {
        navigate(TRAIN_PATH);
        return;
      }

      // If there's a recoverable draft blocking us, discard it and retry
      if (!result.ok && result.reason === "recoverable_draft") {
        if (import.meta.env.DEV) {
          console.log("[handleTrain] recoverable_draft blocking, discarding and retrying");
        }
        discardRecoverableDraft();
        // Brief pause to let state update
        await new Promise((r) => setTimeout(r, 50));
        result = start({
          routine: { id: routine.id, title: routine.title },
          routineDayId: day.id,
          dayLabel: day.label || undefined,
          planned,
        });
      }

      if (result.ok) {
        navigate(TRAIN_PATH);
      } else {
        // Only show toast for truly invalid data
        if (result.reason === "invalid") {
          showToast("Datos de rutina inválidos. Intenta editarla y guardarla de nuevo.", "error");
        } else if (result.reason === "rehydrating") {
          showToast("Restaurando sesión anterior… Vuelve a intentarlo en un momento.", "info");
        }
      }
    },
    [isActive, session, start, navigate, showToast, discardRecoverableDraft],
  );

  const handleDuplicateRoutine = useCallback(
    async (routine: RoutineWithMode) => {
      if (!userId) return;
      const draft = draftFromRoutine(routine);
      const copy = duplicateRoutine(draft, `${routine.title} (copia)`);
      await saveRoutine(userId, copy, "duplicate");
      await flushSave(copy.draftKey);
      void refresh();
    },
    [userId, refresh],
  );

  const handleDeleteRoutine = useCallback(
    async (routine: RoutineWithMode) => {
      if (!userId) return;
      await supabase.from("routine_exercises").delete().eq("routine_id", routine.id);
      await supabase.from("routines").delete().eq("id", routine.id).eq("user_id", userId);
      void refresh();
    },
    [userId, refresh],
  );

  const closeDayPicker = useCallback(() => setDayPickerRoutine(null), []);
  const closeConflict = useCallback(() => setSessionConflict(null), []);

  const handleEditorSave = useCallback((_result: SaveResult) => {
    setEditorOpen(false);
    setEditingRoutine(null);
    void refresh();
  }, [refresh]);

  /**
   * A Day 0 plan becomes a routine the moment it is accepted.
   *
   * The row goes into the list first — the user has just answered three
   * questions and must see the result, not a spinner — and the save follows. If
   * the server refuses, the routine stays on the device and says so; deleting it
   * would lose the plan over a network that never answered.
   */
  const handleDayZeroCreated = useCallback(
    async (plan: DayZeroPlan) => {
      const exerciseCount = plan.days.reduce((total, day) => total + day.exercises.length, 0);
      setTab("mine");
      showToast(`${plan.title} creada con ${exerciseCount} ejercicios disponibles.`);
      if (!userId) return;

      const draft = dayZeroDraft(plan, null);
      const localId =
        typeof globalThis.crypto?.randomUUID === "function"
          ? globalThis.crypto.randomUUID()
          : `day-zero-${Date.now()}`;
      upsertLocalRoutine(dayZeroRoutineRow(plan, localId, userId));

      const result = await saveRoutine(userId, draft, "day_zero");
      if (result.ok) {
        await flushSave(draft.draftKey);
        // The saved row replaces the optimistic one, with the id the server gave it.
        void refresh();
        return;
      }
      showToast(
        "La rutina quedó guardada solo en este dispositivo. Se sincronizará al editarla.",
        "warning",
      );
    },
    [refresh, showToast, upsertLocalRoutine, userId],
  );

  const showMainHeader = !editorOpen;

  return (
    <div
      className={editorOpen ? "flex flex-col" : "flex flex-col gap-4 pb-36 md:pb-12"}
    >
      {showMainHeader && !advancedMode && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setSimpleQuickOpen((prev) => !prev)}
              className="flex h-12 items-center justify-center rounded-2xl px-3 text-sm font-semibold text-white transition-transform duration-150 active:scale-[0.98]"
              style={{
                background: "linear-gradient(180deg, #FF4D42 0%, #E62E24 100%)",
                boxShadow:
                  "0 8px 20px rgba(255, 59, 48, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.22)",
              }}
            >
              Usar Rutina Cronos
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingRoutine(null);
                setEditorOpen(true);
              }}
              className="flex h-12 items-center justify-center rounded-2xl border border-white/[0.09] bg-[#141416] px-3 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-transform duration-150 active:scale-[0.98]"
            >
              Armar mi rutina
            </button>
          </div>
          {simpleQuickOpen && (
            <RoutineArchitectPanel
              simpleMode
              onCreatePlan={async (plan) => {
                await handleDayZeroCreated(plan);
                setSimpleQuickOpen(false);
              }}
            />
          )}
        </div>
      )}

      {showMainHeader && advancedMode && (
        <RoutineCreationSubmenu
          hasVipOffer={Boolean(vipOffer)}
          renderSmart={(collapse) => (
            <DayZeroAssistant
              defaultExpanded
              onCreated={(plan) => {
                void handleDayZeroCreated(plan);
                collapse();
              }}
            />
          )}
          renderArchitect={(collapse) => (
            <RoutineArchitectPanel
              onCreatePlan={async (plan) => {
                await handleDayZeroCreated(plan);
                collapse();
              }}
            />
          )}
          renderVip={() =>
            vipOffer ? (
              <section className="rounded-3xl border border-white/[0.06] bg-[#1C1C1E] p-5">
                <div className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FF3B30]">
                        COACH VIP · RUTINA PERSONALIZADA
                      </span>
                      <h2 className="mt-1 text-lg font-bold tracking-tight text-white">
                        Entrena 1-a-1 con {vipOffer.coachName}
                      </h2>
                    </div>
                    <span className="shrink-0 rounded-full border border-white/[0.06] bg-[#2C2C2E] px-3 py-1 font-mono text-xs font-semibold tabular-nums text-white">
                      ${vipOffer.priceMxn} MXN / {vipOffer.billingCycle}
                    </span>
                  </div>

                  <ul className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.06] bg-black/40 px-3.5 text-xs text-zinc-300">
                    {vipOffer.benefits.map((benefit) => (
                      <li key={benefit} className="flex items-center gap-2.5 py-2.5">
                        <span className="font-mono text-[#FF3B30]" aria-hidden="true">✓</span>
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>

                  {vipRequestStatus === "active" ? (
                    <div className="rounded-2xl border border-[#30D158]/30 bg-[#30D158]/10 px-4 py-3 text-center font-mono text-xs font-bold text-[#30D158]">
                      MIEMBRO VIP ACTIVO
                    </div>
                  ) : vipRequestStatus === "pending_cash_payment" ? (
                    <div className="rounded-2xl border border-white/[0.06] bg-[#2C2C2E] px-4 py-3 text-center text-xs font-medium text-zinc-200">
                      Solicitud enviada · Paga en efectivo directamente con tu Coach en el gym.
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void requestVip()}
                      className="flex h-12 w-full items-center justify-center rounded-2xl bg-[#FF3B30] px-4 text-sm font-semibold text-white transition-transform active:scale-[0.98]"
                    >
                      Solicitar Rutina Personalizada
                    </button>
                  )}
                </div>
              </section>
            ) : null
          }
        />
      )}
      {toast && (
        <div
          style={{
            position: "fixed",
            top: "calc(env(safe-area-inset-top, 0px) + 72px)",
            left: SPACE.md,
            right: SPACE.md,
            zIndex: 50,
            display: "flex",
            alignItems: "center",
            gap: SPACE.sm,
            padding: `${SPACE.sm} ${SPACE.md}`,
            borderRadius: RADIUS.card,
            border: `1px solid ${toast.type === "error" ? DANGER.border : toast.type === "warning" ? ACCENT.border : GLASS.borderStrong}`,
            background: toast.type === "error" ? DANGER.muted : toast.type === "warning" ? ACCENT.subtle : GLASS.fillRaised,
            boxShadow: GLASS.shadow,
            animation: "cronos-sheet-up 200ms ease-out both",
          }}
          role="alert"
          aria-live="polite"
        >
          {toast.type === "error" && <AlertCircle size={18} style={{ color: DANGER.text, flexShrink: 0 }} aria-hidden="true" />}
          {toast.type === "warning" && <AlertCircle size={18} style={{ color: ACCENT.text, flexShrink: 0 }} aria-hidden="true" />}
          {toast.type === "info" && <Loader2 size={18} style={{ color: TEXT.primary, flexShrink: 0, animation: "spin 1s linear infinite" }} aria-hidden="true" />}
          <span style={{ flex: 1, fontSize: TYPE.subhead.size, color: toast.type === "error" ? DANGER.text : toast.type === "warning" ? ACCENT.text : TEXT.primary }}>
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Cerrar"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 28,
              height: 28,
              borderRadius: RADIUS.control,
              border: "none",
              background: "transparent",
              color: TEXT.tertiary,
              cursor: "pointer",
            }}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }}>×</span>
          </button>
        </div>
      )}
      {showMainHeader && (
        <header
          className="-mx-3.5 px-3.5 sm:-mx-6 sm:px-6"
          style={{
            position: "sticky",
            top: 0,
            zIndex: Z_INDEX.sticky,
            paddingTop: SPACE.sm,
            paddingBottom: SPACE.sm,
            background: "rgba(0, 0, 0, 0.84)",
            backdropFilter: "blur(24px)",
            WebkitBackdropFilter: "blur(24px)",
            borderBottom: "1px solid rgba(255, 255, 255, 0.06)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm }}>
            <h1
              style={{
                margin: 0,
                fontSize: TYPE.title1.size,
                lineHeight: TYPE.title1.lineHeight,
                fontWeight: 900,
                letterSpacing: TYPE.title1.tracking,
                color: TEXT.primary,
              }}
            >
              {ROUTINES_UI_LABELS.title}
            </h1>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setCoachOpen(true);
                }}
                aria-label="Abrir Cronos Intelligence"
                title="Cronos Intelligence"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
                style={{
                  borderColor: GLASS.border,
                  backgroundColor: SURFACE.l1,
                  color: ACCENT.base,
                }}
              >
                <Sparkles size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  openNew();
                }}
                aria-label={ROUTINES_UI_LABELS.newRoutine}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
                style={{
                  borderColor: GLASS.border,
                  backgroundColor: SURFACE.l1,
                  color: TEXT.primary,
                }}
              >
                <Plus size={20} strokeWidth={2.25} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>
      )}

      {showMainHeader && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setBiomechanicsOpen(true)}
              className="flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-[#141416] p-3 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-transform duration-150 active:scale-[0.98]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    background: "rgba(255, 59, 48, 0.14)",
                    border: "1px solid rgba(255, 59, 48, 0.24)",
                  }}
                >
                  <Compass size={15} style={{ color: ACCENT.base }} aria-hidden="true" />
                </span>
                <ChevronRight size={14} className="shrink-0 text-zinc-500" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block line-clamp-2 text-xs font-bold leading-snug text-white">
                  Atlas de Agarres, Manerales y Posturas
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-zinc-400">
                  Pies, manerales y ángulos
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setInitialMachineId(null);
                setMachinesAtlasOpen(true);
              }}
              className="flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-[#141416] p-3 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-transform duration-150 active:scale-[0.98]"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    background: "rgba(255, 59, 48, 0.14)",
                    border: "1px solid rgba(255, 59, 48, 0.24)",
                  }}
                >
                  <Dumbbell size={15} style={{ color: ACCENT.base }} aria-hidden="true" />
                </span>
                <ChevronRight size={14} className="shrink-0 text-zinc-500" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block line-clamp-2 text-xs font-bold leading-snug text-white">
                  Atlas de Máquinas del Gym
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-zinc-400">
                  31 equipos · fotos y QR
                </span>
              </div>
            </button>
          </div>

          <div
            role="tablist"
            aria-label={ROUTINES_UI_LABELS.title}
            className="grid grid-cols-2 gap-1 rounded-2xl border border-white/[0.08] bg-[#141416] p-1"
          >
            {TAB_OPTIONS.map((option) => {
              const active = tab === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(option.value as RoutineTab)}
                  className={`flex min-h-[42px] items-center justify-center rounded-xl px-3 text-sm font-semibold transition-all duration-150 active:scale-[0.98] ${
                    active
                      ? "bg-[#26262A] text-white shadow-[0_2px_8px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </>
      )}

      {editorOpen && (
        <RoutineEditor
          routine={editingRoutine}
          onSave={handleEditorSave}
          onClose={() => {
            setEditorOpen(false);
            setEditingRoutine(null);
          }}
        />
      )}

      {!editorOpen && sessionConflict ? (
        <GlassCard raised style={{ border: `1px solid ${ACCENT.border}`, background: ACCENT.subtle }}>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE.sm }}>
            <p style={{ margin: 0, fontSize: TYPE.subhead.size, color: TEXT.primary }}>
              {ROUTINES_UI_LABELS.activeSession} <strong>{sessionConflict.title}</strong>
              {sessionConflict.dayLabel ? ` (${sessionConflict.dayLabel})` : ""}.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE.xs }}>
              <GlassButton
                variant="primary"
                onClick={() => {
                  closeConflict();
                  navigate(TRAIN_PATH);
                }}
              >
                {ROUTINES_UI_LABELS.goToActive}
              </GlassButton>
              <GlassButton variant="ghost" onClick={closeConflict}>
                {ROUTINES_UI_LABELS.understood}
              </GlassButton>
            </div>
          </div>
        </GlassCard>
      ) : null}

      {editorOpen ? null : loading && routines.length === 0 ? (
        <GlassCard raised>
          <p style={{ margin: 0, fontSize: TYPE.subhead.size, color: TEXT.tertiary }} aria-live="polite">
            {ROUTINES_UI_LABELS.loading}
          </p>
        </GlassCard>
      ) : error ? (
        <GlassCard raised>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE.sm }}>
            <p style={{ margin: 0, fontSize: TYPE.subhead.size, fontWeight: 600, color: TEXT.primary }}>
              {ROUTINES_UI_LABELS.loadError}
            </p>
            <p style={{ margin: 0, fontSize: TYPE.caption.size, color: TEXT.secondary }} aria-live="polite">
              {error}
            </p>
            <div>
              <GlassButton variant="secondary" onClick={() => void refresh()}>
                {ROUTINES_UI_LABELS.retry}
              </GlassButton>
            </div>
          </div>
        </GlassCard>
      ) : tab === "catalog" ? (
        <GlassCard raised>
          <div style={{ display: "flex", flexDirection: "column", gap: SPACE.md }}>
            <div>
              <p style={{ margin: 0, fontSize: TYPE.headline.size, fontWeight: TYPE.headline.weight, color: TEXT.primary }}>
                Catálogo oficial
              </p>
              <p style={{ margin: `${SPACE.xs}px 0 0`, fontSize: TYPE.subhead.size, color: TEXT.secondary }}>
                Plantillas publicadas por el equipo Cronos.
              </p>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar catálogo por nivel">
              {(["all", "beginner", "intermediate", "advanced"] as const).map((level) => {
                const active = catalogLevel === level;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCatalogLevel(level)}
                    className="min-h-11 rounded-full border px-3.5 text-xs font-semibold transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: active ? ACCENT.base : SURFACE.l2,
                      borderColor: active ? ACCENT.border : GLASS.border,
                      color: active ? TEXT.onAccent : TEXT.secondary,
                    }}
                  >
                    {level === "all"
                      ? "Todos"
                      : level === "beginner"
                        ? "Principiante"
                        : level === "intermediate"
                          ? "Intermedio"
                          : "Avanzado"}
                  </button>
                );
              })}
            </div>
            {catalogError && <p style={{ margin: 0, fontSize: TYPE.caption.size, color: TEXT.tertiary }}>{catalogError}</p>}
            {catalogLoading ? (
              <p style={{ margin: 0, color: TEXT.secondary }}>Cargando catálogo…</p>
            ) : visibleCatalog.length === 0 ? (
              <p style={{ margin: 0, color: TEXT.secondary }}>{ROUTINES_UI_LABELS.catalogEmptyBody}</p>
            ) : (
              visibleCatalog.map((template) => (
                <div
                  key={template.id}
                  className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#141416] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="m-0 text-[15px] font-bold tracking-tight text-white">
                      {template.title}
                    </p>
                    <p className="mt-1 m-0 font-mono text-[11px] tabular-nums text-zinc-400">
                      {(template.level === "beginner"
                        ? "Principiante"
                        : template.level === "intermediate"
                          ? "Intermedio"
                          : template.level === "advanced"
                            ? "Avanzado"
                            : template.level)} · {template.days} días · {template.exercises} ejercicios{template.goal ? ` · ${template.goal}` : ""}
                    </p>
                  </div>
                  <GlassButton
                    variant="secondary"
                    disabled={!template.remote || cloningTemplate === template.id}
                    onClick={() => void cloneTemplate(template)}
                  >
                    {cloningTemplate === template.id ? "Añadiendo…" : "Añadir a Mis Rutinas"}
                  </GlassButton>
                </div>
              ))
            )}
          </div>
        </GlassCard>
      ) : routineRows.length === 0 ? (
        <GlassCard raised>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: SPACE.md,
              padding: `${SPACE.xl}px ${SPACE.sm}px`,
              textAlign: "center",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: MOTION.minTouchTarget,
                height: MOTION.minTouchTarget,
                borderRadius: RADIUS.control,
                border: `1px solid ${ACCENT.border}`,
                background: ACCENT.subtle,
                color: ACCENT.text,
              }}
            >
              <Plus size={22} aria-hidden="true" />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: SPACE.xs }}>
              <p style={{ margin: 0, fontSize: TYPE.headline.size, fontWeight: TYPE.headline.weight, color: TEXT.primary }}>
                {ROUTINES_UI_LABELS.emptyTitle}
              </p>
              <p style={{ margin: 0, fontSize: TYPE.subhead.size, color: TEXT.secondary }}>
                {ROUTINES_UI_LABELS.emptyBody}
              </p>
            </div>
            <GlassButton variant="primary" icon={<Plus />} onClick={openNew}>
              {ROUTINES_UI_LABELS.newRoutine}
            </GlassButton>
          </div>
        </GlassCard>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: SPACE.md }}>
          {summary.total > 0 ? (
            <div className="flex flex-col gap-2">
              <div
                role="tablist"
                aria-label="Filtrar tipo de rutina"
                className="grid grid-cols-3 gap-1 rounded-full border border-white/[0.08] bg-[#141416] p-1"
              >
                {(
                  [
                    { id: "all", label: `Todas (${summary.total})` },
                    { id: "single", label: `Individual (${summary.single})` },
                    { id: "weekly", label: `Semanal (${summary.weekly})` },
                  ] as const
                ).map((item) => {
                  const active = routineTypeFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setRoutineTypeFilter(item.id)}
                      className={`min-h-9 rounded-full px-2 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                        active
                          ? "bg-[#26262A] text-white shadow-[0_2px_8px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]"
                          : "text-zinc-400"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="m-0 px-1 font-mono text-[11px] tabular-nums text-zinc-500">
                {visibleRoutineRows.length} {visibleRoutineRows.length === 1 ? "rutina" : "rutinas"}
              </p>
            </div>
          ) : null}
          {visibleRoutineRows.map((routine) => (
            <RoutineCard
              key={routine.id}
              routine={routine}
              catalogRevision={catalogRevision}
              onTrain={handleTrain}
              onEdit={() => openEdit(routine)}
              onPlan={() => openPlan(routine)}
              onDuplicate={handleDuplicateRoutine}
              onShare={() => setSharingRoutine(routine)}
              onDelete={handleDeleteRoutine}
            />
          ))}
          <button
            type="button"
            onClick={openNew}
            aria-label={ROUTINES_UI_LABELS.newRoutine}
            className="flex w-full items-center justify-center gap-2 rounded-[22px] border border-dashed border-white/[0.14] bg-[#141416]/70 px-4 py-4 text-sm font-semibold text-zinc-200 transition-all duration-150 active:scale-[0.98] hover:border-white/[0.24] hover:bg-[#141416]"
          >
            <Plus size={18} strokeWidth={2.25} aria-hidden="true" style={{ color: ACCENT.base }} />
            <span>Nueva rutina</span>
          </button>
        </div>
      )}

      {dayPickerRoutine ? (
        <div
          role="presentation"
          onClick={closeDayPicker}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: Z_INDEX.modal,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
            padding: SPACE.sm,
            background: SCRIM.modal,
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
          }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 560 }}>
            <GlassCard raised>
              <div style={{ display: "flex", flexDirection: "column", gap: SPACE.md }}>
                <div>
                  <p style={{ margin: 0, fontSize: TYPE.caption.size, color: TEXT.tertiary }}>
                    {dayPickerRoutine.title}
                  </p>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: TYPE.title2.size,
                      lineHeight: TYPE.title2.lineHeight,
                      fontWeight: TYPE.title2.weight,
                      color: TEXT.primary,
                    }}
                  >
                    {ROUTINES_UI_LABELS.chooseDay}
                  </h3>
                </div>
                <p style={{ margin: 0, fontSize: TYPE.caption.size, color: TEXT.tertiary }}>
                  {ROUTINES_UI_LABELS.chooseDayHint}
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: SPACE.xs }}>
                  {(() => {
                    const draft = draftFromRoutine(dayPickerRoutine);
                    const todayWeekday = (new Date().getDay() + 6) % 7;
                    return draft.days
                      .filter((d) => d.kind === "training")
                      .map((day) => {
                        const label = displayDayLabel(
                          day,
                          dayPickerRoutine.routineMode === "legacy" ? "single" : dayPickerRoutine.routineMode,
                        );
                        const isToday = day.weekday != null && day.weekday === todayWeekday;
                        const dayExercises = day.exercises;
                        const exerciseCount = dayExercises.length;
                        const muscleLabels = dayExercises
                          .map((e) => {
                            const ex = e.exercise;
                            const raw = ex.body_part?.trim() || ex.target?.trim() || "";
                            if (!raw) return null;
                            return ex.body_part ? translateBodyPart(raw) : translateTarget(raw);
                          })
                          .filter(Boolean);
                        const muscleFocus = [...new Set(muscleLabels)].slice(0, 2).join(" · ");

                        return (
                          <button
                            key={day.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const dayObj = draft.days.find((d) => d.id === day.id);
                              if (!dayObj) return;
                              const planned = dayObj.exercises.map((ex) => ({
                                exercise: ex.exercise,
                                target_sets: ex.target_sets,
                                rest_seconds: ex.rest_seconds,
                                rowId: ex.rowId ?? "",
                                order_index: ex.order_index,
                                target_reps_min: ex.target_reps_min,
                                target_reps_max: ex.target_reps_max,
                                dayIndex: dayObj.weekday ?? dayObj.order,
                                dayLabel: dayObj.label,
                                groupId: ex.groupId,
                              }));
                              const result = start({
                                routine: { id: dayPickerRoutine.id, title: dayPickerRoutine.title },
                                routineDayId: dayObj.id,
                                dayLabel: dayObj.label || undefined,
                                planned,
                              });
                              if (result.ok) {
                                closeDayPicker();
                                navigate(TRAIN_PATH);
                              }
                            }}
                            aria-label={`${ROUTINES_UI_LABELS.startWorkout}: ${label}`}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: SPACE.sm,
                              padding: `${SPACE.sm}px ${SPACE.md}px`,
                              borderRadius: RADIUS.control,
                              border: "none",
                              background: "transparent",
                              color: TEXT.primary,
                              fontSize: TYPE.subhead.size,
                              fontWeight: 500,
                              cursor: "pointer",
                              width: "100%",
                              minHeight: MOTION.minTouchTarget,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: SPACE.xs, flex: 1, minWidth: 0 }}>
                              <span
                                style={{
                                  minWidth: 0,
                                  fontSize: TYPE.subhead.size,
                                  fontWeight: 600,
                                  color: TEXT.primary,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {label}
                              </span>
                              {isToday && (
                                <span
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    minWidth: 24,
                                    height: 20,
                                    padding: "0 6px",
                                    borderRadius: RADIUS.pill,
                                    background: ACCENT.subtle,
                                    color: ACCENT.text,
                                    fontSize: TYPE.caption.size,
                                    fontWeight: 600,
                                    flexShrink: 0,
                                  }}
                                >
                                  HOY
                                </span>
                              )}
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: SPACE.xs, flexShrink: 0 }}>
                              {muscleFocus && (
                                <span
                                  style={{
                                    fontSize: TYPE.caption.size,
                                    color: TEXT.secondary,
                                    whiteSpace: "nowrap",
                                  }}
                                >
                                  {muscleFocus}
                                </span>
                              )}
                              <span
                                style={{
                                  fontFamily: TYPE.mono.font,
                                  fontSize: TYPE.caption.size,
                                  fontWeight: 600,
                                  color: TEXT.tertiary,
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {exerciseCount} {exerciseCount === 1 ? "ejercicio" : "ejercicios"}
                              </span>
                              <ChevronRight
                                size={16}
                                aria-hidden="true"
                                style={{ color: TEXT.tertiary, flexShrink: 0 }}
                              />
                            </div>
                          </button>
                        );
                      });
                  })()}
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <GlassButton variant="ghost" onClick={closeDayPicker}>
                    {ROUTINES_UI_LABELS.cancel}
                  </GlassButton>
                </div>
              </div>
            </GlassCard>
          </div>
        </div>
      ) : null}
      <BiomechanicalGripStanceModal
        open={biomechanicsOpen}
        context={
          initialMachineId
            ? { equipmentId: initialMachineId }
            : null
        }
        onClose={() => setBiomechanicsOpen(false)}
      />
      <GymMachinesAtlasModal
        open={machinesAtlasOpen}
        initialEquipmentId={initialMachineId}
        onOpenBiomechanicsForMachine={(equipmentId) => {
          setMachinesAtlasOpen(false);
          setInitialMachineId(equipmentId);
          setBiomechanicsOpen(true);
        }}
        onClose={() => {
          setMachinesAtlasOpen(false);
          if (searchParams.has("machine")) {
            const next = new URLSearchParams(searchParams);
            next.delete("machine");
            setSearchParams(next, { replace: true });
          }
        }}
      />
      <ShareRoutineModal
        routine={sharingRoutine}
        userId={userId}
        ownerName={profile?.display_name || "Atleta Cronos"}
        onClose={() => setSharingRoutine(null)}
      />
      {coachOpen && (
        <Suspense fallback={null}>
          <LazyCronosBottomSheet
            open={coachOpen}
            onClose={() => setCoachOpen(false)}
            userId={userId}
          />
        </Suspense>
      )}
    </div>
  );
}
