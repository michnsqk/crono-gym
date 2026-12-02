export interface RoutineDayMeta {
  id: string;
  order: number;
  weekday: number | null;
  label: string;
  kind: "training" | "rest" | "mobility" | "empty";
}

export interface RoutineMeta {
  v: 1;
  text: string;
  mode: "single" | "weekly";
  days: RoutineDayMeta[];
  supersets?: Record<string, string>;
  notes?: Record<string, string>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateRoutineMeta(value: unknown): value is RoutineMeta {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (v.v !== 1) return false;
  if (typeof v.text !== "string") return false;
  if (v.mode !== "single" && v.mode !== "weekly") return false;
  if (!Array.isArray(v.days)) return false;
  const ids = new Set<string>();
  const orders = new Set<number>();
  const weekdays = new Set<number>();
  for (const d of v.days) {
    if (!d || typeof d !== "object") return false;
    const day = d as Record<string, unknown>;
    if (typeof day.id !== "string" || !UUID_RE.test(day.id)) return false;
    if (typeof day.order !== "number" || !Number.isInteger(day.order) || day.order < 0) return false;
    if (day.weekday !== null && (typeof day.weekday !== "number" || !Number.isInteger(day.weekday) || day.weekday < 0 || day.weekday > 6)) return false;
    if (typeof day.label !== "string") return false;
    if (day.kind !== "training" && day.kind !== "rest" && day.kind !== "mobility" && day.kind !== "empty") return false;
    if (ids.has(day.id)) return false;
    if (orders.has(day.order)) return false;
    if (day.weekday !== null && weekdays.has(day.weekday)) return false;
    ids.add(day.id);
    orders.add(day.order);
    if (day.weekday !== null) weekdays.add(day.weekday);
  }
  if (v.supersets !== undefined) {
    if (!v.supersets || typeof v.supersets !== "object" || Array.isArray(v.supersets)) return false;
    for (const [rowId, groupId] of Object.entries(v.supersets as Record<string, unknown>)) {
      if (typeof rowId !== "string" || !rowId || typeof groupId !== "string" || !groupId) {
        return false;
      }
    }
  }
  if (v.notes !== undefined) {
    if (!v.notes || typeof v.notes !== "object" || Array.isArray(v.notes)) return false;
    for (const [rowId, note] of Object.entries(v.notes as Record<string, unknown>)) {
      if (typeof rowId !== "string" || !rowId || typeof note !== "string") {
        return false;
      }
    }
  }
  return true;
}

export function parseRoutineMeta(raw: string): { text: string; meta: RoutineMeta | null } {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") return { text: "", meta: null };
  if (!trimmed.startsWith("{")) return { text: raw, meta: null };
  try {
    const parsed = JSON.parse(trimmed);
    if (!validateRoutineMeta(parsed)) return { text: raw, meta: null };
    return { text: parsed.text, meta: parsed };
  } catch {
    return { text: raw, meta: null };
  }
}

export function buildRoutineDescription(
  text: string,
  draft: {
    mode: RoutineMeta["mode"];
    days: RoutineDayMeta[];
    supersets?: Record<string, string>;
    notes?: Record<string, string>;
  },
): string {
  const hasSupersets = Boolean(draft.supersets && Object.keys(draft.supersets).length > 0);
  const hasNotes = Boolean(draft.notes && Object.keys(draft.notes).length > 0);
  const meta: RoutineMeta = {
    v: 1,
    text,
    mode: draft.mode,
    days: draft.days.map((d) => ({ id: d.id, order: d.order, weekday: d.weekday, label: d.label, kind: d.kind })),
    ...(hasSupersets ? { supersets: draft.supersets } : {}),
    ...(hasNotes ? { notes: draft.notes } : {}),
  };
  if (!validateRoutineMeta(meta)) throw new Error("routine_meta_invalid");
  const json = JSON.stringify(meta);
  if (json.length > 4096) throw new Error("routine_meta_too_large");
  return json;
}
