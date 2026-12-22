/**
 * DashboardPage.tsx — Cronos Gym home dashboard (Command Center / Today).
 *
 * Instrumento Editorial Cronos: negro profundo, un solo acento crimson,
 * jerarquía clara, números tabulares y sin tarjetas anidadas innecesarias.
 *
 * Layout:
 * - Escritorio: fila superior Hero (8 cols) + lateral PR y Cronos IA (4 cols);
 *   fila inferior Semana (8 cols) + Historial (4 cols).
 * - Móvil: una sola columna en orden de lectura: Header, Hero, Esta semana,
 *   Récords, Historial, Cronos IA, Navegación inferior.
 */

import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  RefreshCw,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Megaphone,
  Menu,
  Sparkles,
  Zap,
  X,
} from "lucide-react";
import { useAdvancedMode } from "@/hooks/useAdvancedMode";
import { WelcomeTourModal, hasSeenWelcomeTour } from "@/components/onboarding/WelcomeTourModal";
import { NewUserQuestHud } from "@/components/onboarding/NewUserQuestHud";

const RequestRoutineModal = lazy(() =>
  import("@/components/coach/portal/RequestRoutineModal").then((m) => ({ default: m.RequestRoutineModal })),
);
const LazyCronosBottomSheet = lazy(() =>
  import("@/components/coach/CronosBottomSheet").then((m) => ({ default: m.CronosBottomSheet })),
);
const LazyTopMenuDrawer = lazy(() =>
  import("@/components/shell/TopMenuDrawer").then((m) => ({ default: m.TopMenuDrawer })),
);

import { useDashboardHome } from "@/lib/dashboard/dashboardHomeModel";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { resolveTrainingIntent } from "@/lib/workout/trainingIntent";
import { getWeekdayIndex } from "@/lib/dashboard/heroCardModel";
import { draftFromRoutine } from "@/lib/routines/routineDayModel";
import type { RoutineDay } from "@/lib/routines/routineDayModel";
import { PROFILE_PATH, PROGRESS_PATH, ROUTINES_PATH, TRAIN_PATH } from "@/components/shell/navItems";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassButton } from "@/components/ui/GlassButton";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import { CoachBanner } from "@/components/coach/portal/CoachBanner";
import { WeeklyProgressSection } from "@/components/dashboard/sections/WeeklyProgressSection";
import { DailyReadinessBanner } from "@/components/dashboard/sections/DailyReadinessBanner";
import { TipSection } from "@/components/dashboard/sections/TipSection";
import { TrainingHeroSection } from "@/components/dashboard/sections/TrainingHeroSection";
import { PRSection } from "@/components/dashboard/sections/PRSection";
import { HistorySection } from "@/components/dashboard/sections/HistorySection";
import { RecoverableDraftSection } from "@/components/dashboard/sections/RecoverableDraftSection";
import { GymClubHubSection } from "@/components/dashboard/sections/GymClubHubSection";
import { UserAvatar } from "@/components/common/UserAvatar";
import {
  ACCENT,
  GLASS,
  SCRIM,
  SPACE,
  STATUS,
  SURFACE,
  TEXT,
  TYPE,
  Z_INDEX,
} from "@/design/tokens";

const TODAY_CANVAS = SURFACE.base;

/** Videogame-loading-screen style tips for the empty feed state. */
interface Tip {
  id: string;
  text: string;
  icon: "lightbulb" | "zap";
  category: "entrenamiento" | "rir-rpe" | "nutricion" | "descanso";
}

const TIP_CATALOG: Tip[] = [
  {
    id: "tip-1",
    text: "Deja 1-2 reps en la reserva (RIR 1-2) para la mayoria de las series.",
    icon: "zap",
    category: "rir-rpe",
  },
  {
    id: "tip-2",
    text: "Descansa 2-3 min entre series de fuerza para recuperar ATP.",
    icon: "zap",
    category: "descanso",
  },
  {
    id: "tip-3",
    text: "Consume 1.6-2.2g de proteinas por kg de peso corporal.",
    icon: "lightbulb",
    category: "nutricion",
  },
  {
    id: "tip-4",
    text: "Duerme 7-9 horas para maximizar la recuperacion.",
    icon: "lightbulb",
    category: "descanso",
  },
  {
    id: "tip-5",
    text: "No entrenes el mismo grupo muscular dos dias seguidos.",
    icon: "zap",
    category: "entrenamiento",
  },
  {
    id: "tip-6",
    text: "Lleva un registro de tus series y pesos para progresar.",
    icon: "lightbulb",
    category: "entrenamiento",
  },
  {
    id: "tip-7",
    text: "El RPE mide el esfuerzo percibido del 1 al 10.",
    icon: "zap",
    category: "rir-rpe",
  },
  {
    id: "tip-8",
    text: "Hidratate antes, durante y despues del entrenamiento.",
    icon: "lightbulb",
    category: "nutricion",
  },
  {
    id: "tip-9",
    text: "Calienta 5-10 min antes de cargas pesadas.",
    icon: "zap",
    category: "entrenamiento",
  },
  {
    id: "tip-10",
    text: "La sobrecarga progresiva es la clave del crecimiento.",
    icon: "lightbulb",
    category: "entrenamiento",
  },
  {
    id: "tip-11",
    text: "Descansa 48h entre sesiones del mismo musculo.",
    icon: "lightbulb",
    category: "descanso",
  },
  {
    id: "tip-12",
    text: "Un RPE de 8-9 es ideal para hipertrofia.",
    icon: "zap",
    category: "rir-rpe",
  },
];

interface DashboardPageProps {
  userId: string;
}

type SessionState = "idle" | "scheduled" | "in-progress" | "completed";

/** Resolves the hero routine title: falls back to day label when raw title is invalid. */
function resolveRoutineTitle(
  routine: { title: string | null | undefined } | null,
  dayLabel: string | null | undefined,
): string {
  const raw = routine?.title?.trim();
  if (!raw || raw.toLowerCase() === "xd" || raw.length <= 1) {
    return dayLabel ?? "Entrenamiento de Hoy";
  }
  return raw;
}

export function DashboardPage({ userId }: DashboardPageProps) {
  const navigate = useNavigate();
  const data = useDashboardHome(userId);
  const isMobile = useMediaQuery("(max-width: 639px)");

  const { announcements, remove: deleteAnnouncement } = useAnnouncements();
  const [tipIndex, setTipIndex] = useState(0);
  const coachId: string | null = null;
  const [requestOpen, setRequestOpen] = useState(false);
  const [advancedMode] = useAdvancedMode();
  const [coachOpen, setCoachOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [announcementsOpen, setAnnouncementsOpen] = useState(false);
  const [storeOpen, setStoreOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(() => !hasSeenWelcomeTour());
  const [metricsExpanded, setMetricsExpanded] = useState(() => advancedMode);
  const [announcementImagePreview, setAnnouncementImagePreview] = useState<{
    url: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    setMetricsExpanded(advancedMode);
  }, [advancedMode]);

  const sessionState = useMemo<SessionState>(() => {
    if (data.isSessionActive) return "in-progress";
    if (data.completedToday) return "completed";
    return data.dailyFocus.isRestDay ? "scheduled" : "idle";
  }, [data.isSessionActive, data.completedToday, data.dailyFocus.isRestDay]);

  const routine = data.heroRoutineSummary;
  const suggested = data.scheduledRoutine ?? data.suggestedRoutine;
  const hasRoutine = routine !== null;

  // Resuelve los ejercicios del día de hoy para la rutina sugerida/programada.
  // Devuelve null cuando no hay rutina, no hay días de entrenamiento, o hoy es descanso.
  const todayPlan = useMemo(() => {
    if (!suggested) return null;
    const fullRoutine = data.routines.find((r) => r.id === suggested.id);
    if (!fullRoutine) return null;
    const weekday = getWeekdayIndex(Date.now());
    const draft = draftFromRoutine(fullRoutine);
    const trainingDays = draft.days.filter((d) => d.kind === "training");
    if (trainingDays.length === 0) return null;
    let todayDay: RoutineDay | undefined;
    if (fullRoutine.routineMode === "weekly") {
      todayDay = trainingDays.find((d) => d.weekday === weekday);
    } else {
      todayDay = trainingDays[weekday % trainingDays.length];
    }
    if (!todayDay || todayDay.exercises.length === 0) return null;
    return { day: todayDay, exercises: todayDay.exercises };
  }, [suggested, data.routines]);

  const weeklyCompleted = data.weeklyProgress.completed;
  const weeklyGoal = data.weeklyProgress.goal;

  const handlePrimary = useCallback(() => {
    const target = suggested ? { id: suggested.id, title: suggested.title } : null;
    const intent = resolveTrainingIntent({
      rehydrating: data.rehydrating,
      session: data.activeSession
        ? { routineId: data.activeSession.routineId, title: data.activeSession.title }
        : null,
      recoverableDraft: data.recoverableDraft
        ? { routineId: data.recoverableDraft.routineId, routineTitle: data.recoverableDraft.routineTitle }
        : null,
      targetRoutineId: target?.id ?? null,
      targetRoutineTitle: target?.title ?? null,
      allowFreeStart: false,
    });

    if (intent.action === "wait") return;
    if (intent.action === "restore") {
      data.restoreDraft();
      navigate(TRAIN_PATH);
      return;
    }
    if (intent.action === "continue") {
      navigate(TRAIN_PATH);
      return;
    }
    if (sessionState === "completed") {
      navigate(PROGRESS_PATH);
      return;
    }
    if (!hasRoutine || !todayPlan || intent.action !== "start" || !target) {
      navigate(ROUTINES_PATH);
      return;
    }

    const { day, exercises } = todayPlan;
    const planned = exercises.map((ex) => ({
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
    const result = data.startSession({
      routine: { id: target.id, title: target.title },
      routineDayId: day.id,
      dayLabel: day.label || undefined,
      planned,
    });
    if (result?.ok) navigate(TRAIN_PATH);
  }, [
    sessionState,
    suggested,
    hasRoutine,
    data.startSession,
    navigate,
    data.rehydrating,
    data.recoverableDraft,
    data.restoreDraft,
    data.activeSession,
    todayPlan,
  ]);

  const heroCta = useMemo<{
    eyebrow: string;
    eyebrowColor: string;
    title: string;
    label: string;
    variant: "primary" | "completed" | "rest";
    disabled: boolean;
    showMeta: boolean;
    onClick: () => void;
  }>(() => {
    if (data.rehydrating) {
      return {
        eyebrow: "Tu sesión de hoy",
        eyebrowColor: ACCENT.text,
        title:
          data.activeSession?.title?.trim() ||
          resolveRoutineTitle(routine, data.dailyFocus.dayLabel),
        label: "Comprobando sesión…",
        variant: "primary",
        disabled: true,
        showMeta: Boolean(routine && routine.exerciseCount > 0),
        onClick: () => {},
      };
    }

    if (data.recoverableDraft != null) {
      const draftTitle = data.recoverableDraft.routineTitle?.trim() || "Entrenamiento";
      return {
        eyebrow: "Sesión recuperable",
        eyebrowColor: ACCENT.text,
        title: draftTitle,
        label: `Recuperar: ${draftTitle}`,
        variant: "primary",
        disabled: false,
        showMeta: Boolean(routine && routine.exerciseCount > 0),
        onClick: handlePrimary,
      };
    }

    if (sessionState === "in-progress") {
      const activeTitle = data.activeSession?.title?.trim();
      return {
        eyebrow: "Sesión en curso",
        eyebrowColor: ACCENT.text,
        title: activeTitle || resolveRoutineTitle(routine, data.dailyFocus.dayLabel),
        label: activeTitle ? `Continuar: ${activeTitle}` : "Continuar entrenamiento",
        variant: "primary",
        disabled: false,
        showMeta: Boolean(routine && routine.exerciseCount > 0),
        onClick: () => navigate(TRAIN_PATH),
      };
    }

    if (sessionState === "completed") {
      return {
        eyebrow: "Entrenamiento completado",
        eyebrowColor: STATUS.success.text,
        title: resolveRoutineTitle(
          data.completedToday ? { title: data.completedToday.title } : routine,
          data.dailyFocus.dayLabel,
        ),
        label: "Ver progreso de hoy",
        variant: "completed",
        disabled: false,
        showMeta: Boolean(routine && routine.exerciseCount > 0),
        onClick: () => navigate(PROGRESS_PATH),
      };
    }

    if (!hasRoutine) {
      return {
        eyebrow: "Primer paso",
        eyebrowColor: ACCENT.text,
        title: resolveRoutineTitle(routine, data.dailyFocus.dayLabel),
        label: "Explorar rutinas",
        variant: "primary",
        disabled: false,
        showMeta: false,
        onClick: () => navigate(ROUTINES_PATH),
      };
    }

    if (!todayPlan) {
      return {
        eyebrow: "Día de descanso",
        eyebrowColor: TEXT.secondary,
        title: data.dailyFocus.dayLabel?.trim() || "Descanso programado",
        label: "Ver plan semanal",
        variant: "rest",
        disabled: false,
        showMeta: false,
        onClick: () => navigate(ROUTINES_PATH),
      };
    }

    return {
      eyebrow: "Tu sesión de hoy",
      eyebrowColor: ACCENT.text,
      title: resolveRoutineTitle(routine, data.dailyFocus.dayLabel),
      label: "Empezar entrenamiento de hoy",
      variant: "primary",
      disabled: false,
      showMeta: Boolean(routine && routine.exerciseCount > 0),
      onClick: handlePrimary,
    };
  }, [
    data.rehydrating,
    data.recoverableDraft,
    data.activeSession?.title,
    data.completedToday,
    data.dailyFocus.dayLabel,
    sessionState,
    hasRoutine,
    todayPlan,
    routine,
    handlePrimary,
    navigate,
  ]);

  const nextTip = useCallback(() => {
    setTipIndex((i) => (i + 1) % TIP_CATALOG.length);
  }, []);

  const firstError = useMemo(() => {
    for (const value of Object.values(data.errors)) {
      if (value !== null) return value;
    }
    return null;
  }, [data.errors]);

  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("es-MX", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date()),
    [],
  );

  const showConflictNotice =
    !!data.activeSession &&
    !!suggested &&
    data.activeSession.routineId !== suggested.id &&
    !data.recoverableDraft;

  return (
    <div
      data-testid="today-command-center-root"
      className="flex w-full min-w-0 max-w-full flex-col gap-4 overflow-x-hidden px-0.5 pt-1 pb-8 sm:gap-5 md:gap-6 md:px-6 md:pb-10"
      style={{
        backgroundColor: TODAY_CANVAS,
      }}
    >
      <header
        className="flex items-center justify-between gap-3 px-0.5"
        aria-label="Encabezado de Today"
      >
        <div className="min-w-0 flex-1">
          <h1
            className="text-xl font-bold leading-tight tracking-tight sm:text-2xl"
            style={{ color: TEXT.primary }}
          >
            {data.greeting}
          </h1>
          <p
            className="mt-0.5 capitalize"
            style={{ ...TYPE.caption, color: TEXT.secondary, margin: 0 }}
          >
            {todayLabel}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setCoachOpen(true)}
            aria-label="Abrir Coach IA"
            title="Coach IA"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: SURFACE.l1,
              borderColor: GLASS.border,
              color: ACCENT.base,
            }}
          >
            <Sparkles size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Abrir menú principal"
            title="Menú"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: SURFACE.l1,
              borderColor: GLASS.border,
              color: TEXT.primary,
            }}
          >
            <Menu size={18} strokeWidth={2} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => navigate(PROFILE_PATH)}
            aria-label="Abrir perfil"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border p-1 transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: SURFACE.l1,
              borderColor: GLASS.border,
              color: TEXT.primary,
            }}
          >
            <UserAvatar name={data.displayName ?? userId} size={34} />
          </button>
        </div>
      </header>

      {/* 1. Hero CTA Principal OLED */}
      <section
        aria-label="Entrenamiento de hoy"
        className="flex flex-col gap-3 rounded-3xl border p-4"
        style={{
          backgroundColor: SURFACE.l1,
          borderColor: GLASS.border,
        }}
      >
        {data.loading ? (
          <div className="space-y-3" aria-busy="true">
            <div
              className="h-5 w-32 animate-pulse rounded-lg"
              style={{ backgroundColor: SURFACE.l2 }}
            />
            <div
              className="h-7 w-48 animate-pulse rounded-lg"
              style={{ backgroundColor: SURFACE.l2 }}
            />
            <div
              className="h-12 w-full animate-pulse rounded-2xl"
              style={{ backgroundColor: SURFACE.l2 }}
            />
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: heroCta.eyebrowColor }}
                >
                  {heroCta.eyebrow}
                </span>
                <h2
                  className="mt-1 break-words text-lg font-bold leading-snug tracking-tight"
                  style={{ color: TEXT.primary }}
                >
                  {heroCta.title}
                </h2>
              </div>
              {heroCta.showMeta && routine && routine.exerciseCount > 0 && (
                <span
                  className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums"
                  style={{
                    fontFamily: TYPE.mono.font,
                    backgroundColor: SURFACE.l2,
                    color: TEXT.secondary,
                  }}
                >
                  ~{Math.max(15, routine.estimatedDurationMin)} min
                </span>
              )}
            </div>

            {heroCta.showMeta && (data.dailyFocus.dayLabel || (routine && routine.exerciseCount > 0)) && (
              <div className="flex flex-wrap items-center gap-2">
                {data.dailyFocus.dayLabel && (
                  <span
                    className="rounded-full px-3 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: SURFACE.l2,
                      color: TEXT.primary,
                    }}
                  >
                    {data.dailyFocus.dayLabel}
                  </span>
                )}
                {routine && routine.exerciseCount > 0 && (
                  <span
                    className="rounded-full px-3 py-1 text-xs tabular-nums"
                    style={{
                      fontFamily: TYPE.mono.font,
                      backgroundColor: SURFACE.l2,
                      color: TEXT.secondary,
                    }}
                  >
                    {routine.exerciseCount} ejercicios
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={heroCta.disabled}
              onClick={heroCta.onClick}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold tracking-tight transition-transform active:scale-[0.98] disabled:opacity-50 sm:text-base"
              style={
                heroCta.variant === "completed"
                  ? {
                      backgroundColor: STATUS.success.muted,
                      border: `1px solid ${STATUS.success.border}`,
                      color: STATUS.success.text,
                    }
                  : heroCta.variant === "rest"
                    ? {
                        backgroundColor: SURFACE.l2,
                        border: `1px solid ${GLASS.border}`,
                        color: TEXT.primary,
                      }
                    : {
                        backgroundColor: ACCENT.base,
                        color: TEXT.onAccent,
                        boxShadow: `0 10px 26px ${ACCENT.glow}`,
                      }
              }
            >
              {heroCta.variant === "completed" ? (
                <CheckCircle2 size={18} className="shrink-0" aria-hidden="true" />
              ) : heroCta.variant === "rest" ? (
                <CalendarDays size={18} className="shrink-0" aria-hidden="true" />
              ) : (
                <Zap size={18} className="shrink-0" fill="currentColor" aria-hidden="true" />
              )}
              <span className="truncate">{heroCta.label}</span>
            </button>
          </>
        )}
      </section>

      {/* 2. Avisos del Gimnasio (solo cuando hay activos, diseño compacto colapsable) */}
      {announcements.length > 0 && (
        <section
          className="rounded-2xl border p-3.5"
          style={{
            backgroundColor: SURFACE.l1,
            borderColor: GLASS.border,
          }}
        >
          <button
            type="button"
            aria-expanded={announcementsOpen}
            onClick={() => setAnnouncementsOpen((prev) => !prev)}
            className="flex min-h-11 w-full items-center justify-between gap-2 text-left transition-transform active:scale-[0.98]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: ACCENT.subtle,
                  border: `1px solid ${ACCENT.border}`,
                  color: ACCENT.base,
                }}
              >
                <Megaphone size={14} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span
                  className="block font-mono text-xs font-semibold uppercase tracking-wider"
                  style={{ color: TEXT.secondary }}
                >
                  Avisos del Gimnasio
                </span>
                {!announcementsOpen && (
                  <>
                    <p className="truncate text-sm font-semibold" style={{ color: TEXT.primary }}>
                      {announcements[0].title}
                    </p>
                    {announcements[0].body && (
                      <p className="truncate text-xs" style={{ color: TEXT.secondary }}>
                        {announcements[0].body}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span
                className="rounded-full px-2 py-0.5 font-mono text-xs font-semibold tabular-nums"
                style={{
                  backgroundColor: SURFACE.l2,
                  color: TEXT.secondary,
                }}
              >
                {announcements.length}
              </span>
              <ChevronDown
                size={16}
                className={`transition-transform ${announcementsOpen ? "rotate-180" : "rotate-0"}`}
                style={{ color: TEXT.secondary }}
                aria-hidden="true"
              />
            </div>
          </button>

          {announcementsOpen && (
            <div className="mt-3 space-y-2.5 border-t pt-3" style={{ borderColor: GLASS.border }}>
              {announcements.slice(0, 3).map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-xl p-2.5"
                  style={{ backgroundColor: SURFACE.l2 }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold tracking-tight" style={{ color: TEXT.primary }}>
                      {a.title}
                    </p>
                    {a.body && (
                      <p className="mt-0.5 text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
                        {a.body}
                      </p>
                    )}
                  </div>
                  {a.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setAnnouncementImagePreview({ url: a.imageUrl!, title: a.title })
                      }
                      aria-label={`Ver imagen del aviso ${a.title}`}
                      className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border transition-transform active:scale-[0.98]"
                      style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border }}
                    >
                      <img
                        src={a.imageUrl}
                        alt={a.title}
                        width={56}
                        height={56}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 2b. Modo Tutorial / Misiones iniciales (se oculta al descartar) */}
      <NewUserQuestHud
        hasRoutine={Boolean(hasRoutine || todayPlan)}
        hasWorkout={weeklyCompleted > 0 || data.recentSessions.length > 0}
        onOpenTour={() => setTourOpen(true)}
      />

      {/* 3. Tienda / Productos (Vista Previa) */}
      <GymClubHubSection
        userId={userId}
        compactPreview
        onViewAll={() => setStoreOpen(true)}
      />

      {firstError !== null && (
        <GlassCard raised style={{ border: `1px solid ${STATUS.error.border}` }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: SPACE.md,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: SPACE.sm,
                color: STATUS.error.text,
                fontSize: TYPE.body.size,
              }}
            >
              <span aria-hidden="true" style={{ display: "inline-flex" }}>
                <AlertTriangle size={20} />
              </span>
              <span>{firstError}</span>
            </div>
            <GlassButton
              variant="primary"
              icon={<RefreshCw size={16} />}
              onClick={() => void data.refreshAll()}
            >
              Reintentar
            </GlassButton>
          </div>
        </GlassCard>
      )}

      {/* 4. Métricas Avanzadas Plegadas (siempre colapsable, full-width sin tarjetas anidadas) */}
      <section className="flex w-full flex-col gap-4">
        <button
          type="button"
          aria-expanded={metricsExpanded}
          onClick={() => setMetricsExpanded((prev) => !prev)}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-semibold tracking-tight transition-transform active:scale-[0.98]"
          style={{
            backgroundColor: SURFACE.l1,
            borderColor: GLASS.border,
            color: TEXT.primary,
          }}
        >
          <span>Ver resumen de rendimiento</span>
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-2.5 py-1 font-mono text-xs font-semibold tabular-nums"
              style={{ backgroundColor: SURFACE.l2, color: TEXT.secondary }}
            >
              {weeklyCompleted}/{weeklyGoal} ses.
            </span>
            <ChevronDown
              size={17}
              className={`transition-transform ${
                metricsExpanded ? "rotate-180" : "rotate-0"
              }`}
              style={{ color: TEXT.secondary }}
              aria-hidden="true"
            />
          </div>
        </button>

        {metricsExpanded && (
          <div
            data-testid="today-command-center"
            className="grid w-full grid-cols-1 gap-4 pb-6 md:gap-6 xl:grid-cols-12 items-start"
          >
            <div className="flex flex-col gap-5 md:gap-6 min-w-0 xl:col-span-8">
              <DailyReadinessBanner
                sessionsLast7Days={weeklyCompleted}
                weeklyTargetDays={weeklyGoal}
                workoutsThisMonth={data.recentSessions.length}
              />
              <TrainingHeroSection
                greeting={data.greeting}
                hasRoutine={hasRoutine}
                routineTitle={resolveRoutineTitle(routine, data.dailyFocus.dayLabel)}
                exerciseCount={hasRoutine ? routine!.exerciseCount : 0}
                estimatedDurationMin={hasRoutine ? routine!.estimatedDurationMin : 0}
                muscleCounts={data.muscleCounts}
                ctaLabel={heroCta.label}
                rehydrating={data.rehydrating}
                onPrimary={handlePrimary}
                focusLabel={hasRoutine ? data.dailyFocus.dayLabel : null}
                isCompleted={sessionState === "completed"}
                completedSummary={data.completedToday}
                coachAssigned={Boolean(data.heroRoutineSummary?.assignedByCoach)}
                onExtra={() => navigate(TRAIN_PATH)}
                isRecoverable={!!data.recoverableDraft}
                compact={isMobile}
              />
              {coachId && (
                <>
                  <CoachBanner coachId={coachId} onRequestRoutine={() => setRequestOpen(true)} />
                  <Suspense fallback={null}>
                    <RequestRoutineModal
                      coachId={coachId}
                      open={requestOpen}
                      onClose={() => setRequestOpen(false)}
                      onSuccess={() => setRequestOpen(false)}
                    />
                  </Suspense>
                </>
              )}
              {showConflictNotice && data.activeSession && (
                <GlassCard raised style={{ padding: SPACE.card, border: `1px solid ${GLASS.borderStrong}` }}>
                  <p style={{ ...TYPE.body, color: TEXT.secondary, margin: 0 }}>
                    Entrenamiento activo: <strong style={{ color: TEXT.primary }}>{data.activeSession.title}</strong>.
                    La rutina programada no se ha iniciado para proteger la sesión actual.
                  </p>
                </GlassCard>
              )}
              {data.recoverableDraft && (
                <RecoverableDraftSection
                  routineTitle={data.recoverableDraft.routineTitle}
                  onContinue={() => {
                    data.restoreDraft();
                    navigate(TRAIN_PATH);
                  }}
                  onDiscard={data.discardDraft}
                />
              )}
              <WeeklyProgressSection
                weeklyCompleted={weeklyCompleted}
                weeklyGoal={weeklyGoal}
                weeklyPlan={data.weeklyPlan}
                streakStats={data.streakStats}
              />
            </div>

            <div className="flex flex-col gap-5 md:gap-6 min-w-0 xl:col-span-4">
              <HistorySection
                sessions={data.recentSessions}
                maxVisible={isMobile ? 3 : 4}
                onRepeatSession={(detail, planned) => {
                  const res = data.startSession({
                    routine: detail.routineId
                      ? { id: detail.routineId, title: detail.title }
                      : null,
                    dayLabel: detail.title,
                    planned,
                  });
                  if (res?.ok || res?.reason === "active_session") {
                    navigate(TRAIN_PATH);
                  }
                }}
              />
              <PRSection topRecords={data.topRecords} recentPRs={data.recentPRs} compact={isMobile} />
              <TipSection
                tip={TIP_CATALOG[tipIndex]}
                onNext={nextTip}
                announcements={announcements}
                onDelete={deleteAnnouncement}
              />
            </div>
          </div>
        )}
      </section>

      {coachOpen && (
        <Suspense fallback={null}>
          <LazyCronosBottomSheet
            open={coachOpen}
            onClose={() => setCoachOpen(false)}
            userId={userId}
          />
        </Suspense>
      )}

      {menuOpen && (
        <Suspense fallback={null}>
          <LazyTopMenuDrawer
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            displayName={data.displayName}
            onOpenStore={() => setStoreOpen(true)}
            onOpenTour={() => setTourOpen(true)}
          />
        </Suspense>
      )}

      <WelcomeTourModal open={tourOpen} onClose={() => setTourOpen(false)} />

      {storeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tienda y Clases del Gimnasio"
          className="fixed inset-0 flex items-end justify-center p-4 sm:items-center"
          style={{ zIndex: Z_INDEX.modal, backgroundColor: SCRIM.modal }}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border p-4"
            style={{ backgroundColor: SURFACE.base, borderColor: GLASS.border }}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-base font-bold" style={{ color: TEXT.primary }}>
                Tienda y Clases
              </span>
              <button
                type="button"
                onClick={() => setStoreOpen(false)}
                aria-label="Cerrar tienda"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full"
                style={{ backgroundColor: SURFACE.l1, color: TEXT.secondary }}
              >
                <X size={18} />
              </button>
            </div>
            <GymClubHubSection userId={userId} />
          </div>
        </div>
      )}

      {announcementImagePreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Imagen del aviso: ${announcementImagePreview.title}`}
          onClick={() => setAnnouncementImagePreview(null)}
          className="fixed inset-0 flex items-center justify-center p-4 backdrop-blur-xl"
          style={{ zIndex: Z_INDEX.modal, backgroundColor: SCRIM.modal }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-3xl border p-3"
            style={{ backgroundColor: SURFACE.l1, borderColor: GLASS.border }}
          >
            <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
              <span className="truncate text-sm font-semibold tracking-tight" style={{ color: TEXT.primary }}>
                {announcementImagePreview.title}
              </span>
              <button
                type="button"
                onClick={() => setAnnouncementImagePreview(null)}
                aria-label="Cerrar imagen del aviso"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full"
                style={{ backgroundColor: SURFACE.l2, color: TEXT.secondary }}
              >
                <X size={16} />
              </button>
            </div>
            <img
              src={announcementImagePreview.url}
              alt={announcementImagePreview.title}
              width={800}
              height={600}
              loading="lazy"
              decoding="async"
              className="max-h-[75vh] w-full rounded-2xl object-contain"
              style={{ backgroundColor: SURFACE.base }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
