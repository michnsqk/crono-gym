import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  Download,
  Dumbbell,
  Flame,
  Pin,
  Radio,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { MACHINE_GUIDE_CATALOG } from "@/data/machineGuideCatalog";
import { CRONOS_ATTACHMENTS_GUIDE } from "@/lib/workout/biomechanicalGripStance";
import { equipmentMap } from "@/data/equipmentMap";
import { loadCatalog } from "@/lib/catalog/catalogLoader";
import { getExercisesForMachine } from "@/lib/catalog/machineExercisesResolver";
import type { CatalogExercise } from "@/lib/catalog/types";
import { resolveMediaUrl } from "@/lib/media/mediaResolver";
import { useStationNote } from "@/hooks/useStationNote";
import { emitStationPresencePing } from "@/services/smartGymService";
import { isWebNfcSupported, startMachineNfcScan } from "@/lib/pwa/webNfc";
import {
  getPwaInstallState,
  initPwaInstallCapture,
  promptPwaInstall,
  subscribePwaInstall,
} from "@/lib/pwa/installPrompt";
import { supabase } from "@lib/supabase";
import { submitMachineReport } from "@/services/gymOperationsService";
import { ACCENT, GLASS, STATUS, SURFACE, TEXT } from "@/design/tokens";

const REPORT_REASONS = [
  "Cable o polea dañada",
  "Asiento o pin atorado",
  "Falta maneral / discos",
  "Ruido mecánico o desgaste",
] as const;

const MUSCLE_GROUP_LABELS: Record<string, string> = {
  chest: "Pecho",
  "upper-back": "Espalda",
  "lower-back": "Lumbar",
  deltoids: "Hombro",
  biceps: "Bíceps",
  triceps: "Tríceps",
  forearm: "Antebrazo",
  trapezius: "Trapecio",
  quadriceps: "Cuádriceps",
  hamstring: "Femoral",
  gluteal: "Glúteo",
  calves: "Pantorrilla",
  adductors: "Aductores",
  abs: "Abdomen",
  obliques: "Oblicuos",
  neck: "Cuello",
  cardio: "Cardio",
};

function formatMuscleFilterLabel(ex: CatalogExercise): string {
  const key = (ex.muscle_group || "").toLowerCase();
  return MUSCLE_GROUP_LABELS[key] || (ex.target ? ex.target : "General");
}

function extractExerciseSteps(ex: CatalogExercise, fallbackTip: string): string[] {
  const stepList = ex.instruction_steps?.es ?? ex.instruction_steps?.en;
  if (Array.isArray(stepList) && stepList.length > 0) {
    return stepList.filter((s) => typeof s === "string" && s.trim().length > 0);
  }
  const summaryText = ex.instructions?.es ?? ex.instructions?.en;
  if (typeof summaryText === "string" && summaryText.trim().length > 0) {
    return [summaryText.trim()];
  }
  return fallbackTip ? [fallbackTip] : [];
}

export function PublicMachinePage() {
  const { equipmentId } = useParams<{ equipmentId: string }>();
  const navigate = useNavigate();
  const normalizedId = (equipmentId ?? "").trim().toUpperCase();

  const [userId, setUserId] = useState<string | null>(null);
  const [lazyCatalog, setLazyCatalog] = useState<readonly CatalogExercise[] | undefined>(
    undefined,
  );
  const [activeViewIdx, setActiveViewIdx] = useState(0);
  const [failedViews, setFailedViews] = useState<Record<string, boolean>>({});
  const [failedGifIds, setFailedGifIds] = useState<Record<string, boolean>>({});
  const [muscleFilter, setMuscleFilter] = useState<string>("ALL");
  const [expandedExId, setExpandedExId] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [customReason, setCustomReason] = useState("");
  const [reportSent, setReportSent] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [canDirectInstall, setCanDirectInstall] = useState<boolean>(
    () => getPwaInstallState().canPrompt,
  );
  const [isInstalledPwa, setIsInstalledPwa] = useState<boolean>(
    () => getPwaInstallState().isInstalled,
  );
  const [nfcListening, setNfcListening] = useState(false);

  const primaryMachineExerciseId = useMemo(
    () => getExercisesForMachine(normalizedId)[0]?.id ?? normalizedId,
    [normalizedId],
  );
  const { note: stationSetupNote, setNote: setStationSetupNote, syncState: stationNoteSync } =
    useStationNote({
      userId,
      equipmentId: normalizedId || "NONE",
      exerciseId: primaryMachineExerciseId || null,
    });

  useEffect(() => {
    if (!userId || !normalizedId) return;
    void emitStationPresencePing(userId, normalizedId);
  }, [userId, normalizedId]);

  useEffect(() => {
    if (!nfcListening) return undefined;
    let stopScan: (() => void) | undefined;
    void startMachineNfcScan((detectedId) => {
      setNfcListening(false);
      navigate(`/maquina/${encodeURIComponent(detectedId)}`);
    }).then((cleanup) => {
      stopScan = cleanup;
    });
    return () => {
      stopScan?.();
    };
  }, [nfcListening, navigate]);

  useEffect(() => {
    setActiveViewIdx(0);
    setMuscleFilter("ALL");
    setExpandedExId(null);
  }, [normalizedId]);

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (alive) setUserId(data.session?.user.id ?? null);
      })
      .catch(() => undefined);

    initPwaInstallCapture();
    const unsub = subscribePwaInstall((state) => {
      if (!alive) return;
      setCanDirectInstall(state.canPrompt);
      setIsInstalledPwa(state.isInstalled);
    });

    loadCatalog()
      .then((rows) => {
        if (!alive) return;
        if (Array.isArray(rows)) setLazyCatalog(rows);
      })
      .catch(() => undefined);

    return () => {
      alive = false;
      unsub();
    };
  }, []);

  const machine = useMemo(
    () =>
      MACHINE_GUIDE_CATALOG.find((m) => m.equipmentId.toUpperCase() === normalizedId) ?? null,
    [normalizedId],
  );

  const attachment = useMemo(
    () =>
      !machine
        ? CRONOS_ATTACHMENTS_GUIDE.find((a) => a.equipmentId.toUpperCase() === normalizedId) ?? null
        : null,
    [machine, normalizedId],
  );

  const equipmentEntry = equipmentMap[normalizedId];
  const views = useMemo(() => {
    if (equipmentEntry?.views?.length) return equipmentEntry.views.map((v) => v.src);
    if (attachment?.imageUrl) return [attachment.imageUrl];
    return [];
  }, [attachment, equipmentEntry]);

  const matchingExercises = useMemo(
    () => getExercisesForMachine(normalizedId, lazyCatalog),
    [normalizedId, lazyCatalog],
  );

  const muscleFilterOptions = useMemo(() => {
    if (matchingExercises.length <= 6) return [];
    const seen = new Set<string>();
    const options: string[] = [];
    for (const ex of matchingExercises) {
      const label = formatMuscleFilterLabel(ex);
      if (!seen.has(label)) {
        seen.add(label);
        options.push(label);
      }
    }
    return options.length > 1 ? options : [];
  }, [matchingExercises]);

  const visibleExercises = useMemo(() => {
    if (muscleFilter === "ALL") return matchingExercises;
    return matchingExercises.filter((ex) => formatMuscleFilterLabel(ex) === muscleFilter);
  }, [matchingExercises, muscleFilter]);

  const displayName =
    machine?.name ?? attachment?.name ?? equipmentEntry?.name ?? null;
  const displayGroup = machine?.group ?? (attachment ? "Maneral / Accesorio" : "Cronos Gym");
  const displayMuscles = machine?.muscles ?? [...(attachment?.primaryMuscles ?? [])];
  const displayTip = machine?.tip ?? attachment?.whyUseIt ?? "";

  if (!displayName) {
    return (
      <main
        className="flex min-h-screen w-full items-center justify-center px-4 py-12 text-white"
        style={{ backgroundColor: SURFACE.base }}
      >
        <section
          className="w-full max-w-md rounded-3xl p-6 text-center"
          style={{ backgroundColor: SURFACE.l1, border: `1px solid ${GLASS.border}` }}
        >
          <Dumbbell className="mx-auto mb-3 h-10 w-10" style={{ color: ACCENT.base }} />
          <p className="font-mono text-xs font-bold uppercase tracking-widest" style={{ color: ACCENT.text }}>
            {normalizedId || "QR CRONOS GYM"}
          </p>
          <h1 className="mt-1 text-lg font-bold text-white">Equipo no encontrado</h1>
          <p className="mt-2 text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
            Este código no coincide con una estación activa de Cronos Gym. Explora las máquinas
            disponibles desde la app.
          </p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => navigate("/rutinas")}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-2xl px-4 text-sm font-bold text-white"
              style={{ backgroundColor: ACCENT.base }}
            >
              Ver Atlas y Rutinas
            </button>
            <button
              type="button"
              onClick={() => navigate("/inicio")}
              className="inline-flex h-11 flex-1 items-center justify-center rounded-2xl px-4 text-sm font-semibold text-white"
              style={{ backgroundColor: GLASS.fillRaised, border: `1px solid ${GLASS.border}` }}
            >
              Ir al Inicio
            </button>
          </div>
        </section>
      </main>
    );
  }

  const activePhotoSrc = views[activeViewIdx] ?? views[0] ?? "";
  const activePhotoFailed = !activePhotoSrc || Boolean(failedViews[activePhotoSrc]);

  const handleSubmitReport = async () => {
    const finalReason = customReason.trim() || reportReason;
    if (!finalReason || reporting) return;
    setReporting(true);
    try {
      await submitMachineReport({
        equipmentId: normalizedId,
        equipmentName: displayName,
        reportedBy: userId ?? "",
        reason: finalReason,
      });
      setReportSent(true);
      setReportOpen(false);
      setCustomReason("");
    } finally {
      setReporting(false);
    }
  };

  const handleInstallAction = async () => {
    if (canDirectInstall) {
      await promptPwaInstall();
      return;
    }
    navigate("/instalar");
  };

  return (
    <main
      className="min-h-screen w-full max-w-full overflow-x-hidden px-4 pb-28 pt-4 text-white"
      style={{ backgroundColor: SURFACE.base }}
    >
      <div className="mx-auto max-w-2xl space-y-4">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate(userId ? "/rutinas" : "/inicio")}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-white transition-transform duration-150 active:scale-[0.98]"
            style={{ backgroundColor: GLASS.fillRaised, border: `1px solid ${GLASS.border}` }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{userId ? "Rutinas" : "Cronos Gym"}</span>
          </button>

          <span
            className="truncate rounded-full px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider"
            style={{
              backgroundColor: ACCENT.subtle,
              border: `1px solid ${ACCENT.border}`,
              color: ACCENT.text,
            }}
          >
            {normalizedId} · {displayGroup}
          </span>
        </header>

        {/* Hero Title */}
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: ACCENT.text }}>
            CRONOS GYM · ESTACIÓN OFICIAL
          </p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-white">
            {displayName}
          </h1>
        </div>

        {/* Real Gym Equipment Gallery */}
        <div className="space-y-2">
          <div
            className="relative aspect-video w-full overflow-hidden rounded-3xl"
            style={{ backgroundColor: SURFACE.l1, border: `1px solid ${GLASS.border}` }}
          >
            {!activePhotoFailed ? (
              <img
                src={resolveMediaUrl(activePhotoSrc)}
                alt={`${displayName} vista ${activeViewIdx + 1}`}
                onError={() =>
                  setFailedViews((prev) => ({ ...prev, [activePhotoSrc]: true }))
                }
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
                <Dumbbell className="h-10 w-10" style={{ color: ACCENT.base }} aria-hidden="true" />
                <p className="text-xs font-semibold text-white">{displayName}</p>
                <p className="font-mono text-[11px]" style={{ color: TEXT.secondary }}>
                  {normalizedId} · Estación Cronos Gym
                </p>
              </div>
            )}

            {views.length > 0 && (
              <span
                className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold text-white"
                style={{ backgroundColor: SURFACE.overlay, border: `1px solid ${GLASS.border}` }}
              >
                <Camera className="h-3 w-3" />
                Vista {activeViewIdx + 1} / {views.length}
              </span>
            )}
          </div>

          {views.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {views.map((src, idx) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setActiveViewIdx(idx)}
                  className="h-14 w-20 shrink-0 overflow-hidden rounded-xl transition-transform duration-150 active:scale-[0.98]"
                  style={{
                    border:
                      idx === activeViewIdx
                        ? `2px solid ${ACCENT.base}`
                        : `1px solid ${GLASS.border}`,
                    opacity: idx === activeViewIdx ? 1 : 0.65,
                  }}
                >
                  <img
                    src={resolveMediaUrl(src)}
                    alt={`Miniatura ${idx + 1}`}
                    onError={() =>
                      setFailedViews((prev) => ({ ...prev, [src]: true }))
                    }
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Target muscles & Biomechanical tip */}
        {(displayMuscles.length > 0 || displayTip) && (
          <section
            className="space-y-2.5 rounded-2xl p-4"
            style={{ backgroundColor: SURFACE.l1, border: `1px solid ${GLASS.border}` }}
          >
            {displayMuscles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {displayMuscles.map((muscle) => (
                  <span
                    key={muscle}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: ACCENT.subtle, border: `1px solid ${ACCENT.border}` }}
                  >
                    {muscle}
                  </span>
                ))}
              </div>
            )}
            {displayTip && (
              <p className="text-xs leading-relaxed" style={{ color: TEXT.secondary }}>
                <strong className="text-white">Tip del Coach Cronos: </strong>
                {displayTip}
              </p>
            )}
          </section>
        )}

        {/* Persistent Athlete Setup Note when logged in */}
        {userId && (
          <div
            className="flex min-h-[44px] w-full items-center gap-2 rounded-2xl border px-3"
            style={{ backgroundColor: SURFACE.l2, borderColor: GLASS.border }}
          >
            <Pin size={14} className="shrink-0" style={{ color: ACCENT.text }} aria-hidden="true" />
            <input
              type="text"
              value={stationSetupNote}
              onChange={(e) => setStationSetupNote(e.target.value)}
              placeholder="Tu ajuste fijo aquí (ej. Asiento en 4, pin 2)"
              aria-label="Ajuste físico del usuario en esta estación"
              className="min-w-0 flex-1 bg-transparent text-xs text-white outline-none placeholder:text-zinc-500"
            />
            {stationNoteSync !== "idle" && (
              <span className="shrink-0 font-mono text-[10px]" style={{ color: TEXT.tertiary }}>
                {stationNoteSync === "saving"
                  ? "Guardando…"
                  : stationNoteSync === "offline"
                    ? "Local"
                    : "Fijado"}
              </span>
            )}
          </div>
        )}

        {/* Primary CTA + Quick Install Banner for Guests */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() =>
              navigate(
                userId
                  ? `/entrenar?machine=${encodeURIComponent(normalizedId)}`
                  : "/inicio",
              )
            }
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold text-white transition-transform duration-150 active:scale-[0.98]"
            style={{ backgroundColor: ACCENT.base, boxShadow: `0 4px 18px ${ACCENT.glow}` }}
          >
            {userId ? <Flame className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
            <span>
              {userId
                ? "Entrenar / Abrir estación en sesión"
                : "Abrir Cronos Gym y registrar tus pesos"}
            </span>
          </button>

          {isWebNfcSupported() && (
            <button
              type="button"
              onClick={() => setNfcListening((prev) => !prev)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border px-4 text-xs font-semibold text-white transition-transform duration-150 active:scale-[0.98]"
              style={{
                backgroundColor: SURFACE.l2,
                borderColor: nfcListening ? ACCENT.border : GLASS.border,
              }}
            >
              <Radio size={15} style={{ color: nfcListening ? ACCENT.text : TEXT.secondary }} aria-hidden="true" />
              <span>{nfcListening ? "Acerque el teléfono al tag NFC…" : "Escanear otra máquina por NFC"}</span>
            </button>
          )}

          {!userId && !isInstalledPwa && (
            <button
              type="button"
              onClick={() => void handleInstallAction()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 px-4 text-xs font-semibold text-white transition-transform duration-150 active:scale-[0.98]"
              style={{ backgroundColor: SURFACE.l2 }}
            >
              {canDirectInstall ? (
                <Download className="h-3.5 w-3.5" style={{ color: ACCENT.text }} />
              ) : (
                <Smartphone className="h-3.5 w-3.5" style={{ color: ACCENT.text }} />
              )}
              <span>
                {canDirectInstall
                  ? "Instalar App Cronos Gym en un toque"
                  : "Descargar / Instalar App Cronos Gym"}
              </span>
            </button>
          )}
        </div>

        {/* Exercises & Animated GIFs (guaranteed 5-20 per station) */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: TEXT.secondary }}>
              Ejercicios disponibles (
              <span className="font-mono tabular-nums text-white">{visibleExercises.length}</span>
              )
            </h2>
          </div>

          {muscleFilterOptions.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Filtrar ejercicios por grupo">
              <button
                type="button"
                onClick={() => setMuscleFilter("ALL")}
                className="h-8 shrink-0 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-transform duration-150 active:scale-[0.98]"
                style={{
                  backgroundColor: muscleFilter === "ALL" ? ACCENT.base : SURFACE.l2,
                  color: muscleFilter === "ALL" ? TEXT.primary : TEXT.secondary,
                }}
              >
                Todos
              </button>
              {muscleFilterOptions.map((opt) => {
                const active = muscleFilter === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setMuscleFilter(opt)}
                    className="h-8 shrink-0 rounded-full px-3 text-xs font-medium whitespace-nowrap transition-transform duration-150 active:scale-[0.98]"
                    style={{
                      backgroundColor: active ? ACCENT.base : SURFACE.l2,
                      color: active ? TEXT.primary : TEXT.secondary,
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {visibleExercises.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {visibleExercises.map((ex) => {
                const gifSrc = resolveMediaUrl(ex.gif_url || ex.image || "");
                const expanded = expandedExId === ex.id;
                const steps = extractExerciseSteps(ex, displayTip);
                const gifBroken = !gifSrc || Boolean(failedGifIds[ex.id]);

                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setExpandedExId((prev) => (prev === ex.id ? null : ex.id))}
                    className="flex flex-col gap-2.5 rounded-2xl p-3 text-left transition-transform duration-150 active:scale-[0.99]"
                    style={{
                      backgroundColor: SURFACE.l1,
                      border: `1px solid ${expanded ? ACCENT.border : GLASS.border}`,
                    }}
                  >
                    <div className="flex w-full items-center gap-3">
                      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-black">
                        {!gifBroken ? (
                          <img
                            src={gifSrc}
                            alt={ex.name_es ?? ex.name}
                            onError={() =>
                              setFailedGifIds((prev) => ({ ...prev, [ex.id]: true }))
                            }
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Dumbbell className="h-5 w-5 text-neutral-500" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">
                          {ex.name_es ?? ex.name}
                        </p>
                        {steps[0] && (
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-neutral-400">
                            {steps[0]}
                          </p>
                        )}
                        <span className="mt-1 inline-block text-[10px] font-bold" style={{ color: ACCENT.text }}>
                          {expanded ? "Ocultar técnica ▲" : "Ver GIF y pasos ▼"}
                        </span>
                      </div>
                    </div>

                    {expanded && (
                      <div
                        className="w-full space-y-2 rounded-xl p-2.5"
                        style={{ backgroundColor: GLASS.fillFaint, border: `1px solid ${GLASS.border}` }}
                      >
                        {!gifBroken && (
                          <div className="mx-auto aspect-square w-44 overflow-hidden rounded-xl bg-black">
                            <img
                              src={gifSrc}
                              alt={ex.name_es ?? ex.name}
                              className="h-full w-full object-contain"
                            />
                          </div>
                        )}
                        {steps.length > 0 && (
                          <ol className="list-decimal space-y-1 pl-4 text-[11px] text-neutral-200">
                            {steps.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ol>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <ul
              className="space-y-1.5 rounded-2xl p-3.5"
              style={{ backgroundColor: SURFACE.l1, border: `1px solid ${GLASS.border}` }}
            >
              {(machine?.exercises ?? attachment?.recommendedExercises ?? []).map((item) => (
                <li key={item} className="flex items-center gap-2 text-xs text-white">
                  <Check className="h-3.5 w-3.5 shrink-0" style={{ color: STATUS.success.text }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Report maintenance issue */}
        <section
          className="rounded-2xl p-3.5"
          style={{ backgroundColor: SURFACE.l1, border: `1px solid ${GLASS.border}` }}
        >
          {reportSent ? (
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: STATUS.success.text }}>
              <Check className="h-4 w-4 shrink-0" />
              <span>¡Gracias! Reporte enviado en vivo a administración de Cronos Gym.</span>
            </div>
          ) : !reportOpen ? (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold text-neutral-300"
            >
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <span>Reportar falla o mantenimiento en esta máquina</span>
            </button>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-bold text-white">¿Qué falla presenta {displayName}?</p>
              <div className="flex flex-wrap gap-1.5">
                {REPORT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setReportReason(reason)}
                    className="rounded-full px-3 py-1.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: reportReason === reason ? ACCENT.subtle : GLASS.fill,
                      border: `1px solid ${reportReason === reason ? ACCENT.border : GLASS.border}`,
                      color: reportReason === reason ? ACCENT.text : TEXT.secondary,
                    }}
                  >
                    {reason}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Detalle opcional (ej. cable suelto, tornillo flojo)"
                className="h-10 w-full rounded-xl border border-white/10 bg-black/50 px-3 text-xs text-white placeholder:text-neutral-500"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleSubmitReport()}
                  disabled={reporting}
                  className="h-10 flex-1 rounded-xl text-xs font-bold text-white"
                  style={{ backgroundColor: ACCENT.base }}
                >
                  {reporting ? "Enviando…" : "Enviar reporte"}
                </button>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="h-10 rounded-xl border border-white/10 px-4 text-xs font-semibold text-neutral-300"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
