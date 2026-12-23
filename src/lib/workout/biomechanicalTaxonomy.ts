/**
 * biomechanicalTaxonomy.ts — Complete 10-pattern biomechanical posture, grip & stance atlas.
 *
 * Covers all 16 MovementPatterns in Cronos Gym with 25+ high-rigor variants,
 * muscle-shift deltas, joint stress profiles, 3 immediate execution cues,
 * interactive SVG diagram specs, verified equipmentMap IDs, and direct Pose AI bridge.
 */

import type { Slug } from "react-muscle-highlighter";
import type { BiomechExerciseMode } from "@/lib/ai/poseBiomechanics";
import type { BiomechanicsContextInput } from "./biomechanicalGripStance";

export type AtlasPatternId =
  | "squat"
  | "hinge"
  | "horizontal_push"
  | "vertical_push"
  | "vertical_pull"
  | "horizontal_pull"
  | "curl"
  | "triceps"
  | "shoulders_iso"
  | "core_leg_iso";

export type RomProfile = "stretched" | "midrange" | "shortened" | "full";
export type JointStressLevel = "low" | "moderate" | "high";

export interface MuscleShiftItem {
  muscle: string;
  slug: Slug;
  delta: "+2" | "+1" | "0" | "-1";
  role: "primary" | "secondary";
}

export interface JointStressItem {
  joint: string;
  level: JointStressLevel;
  note: string;
}

export type BiomechDiagramSpec =
  | {
      kind: "footplate";
      leftX: number;
      rightX: number;
      y: number;
      toeDeg: number;
      pressure: "heel" | "midfoot" | "forefoot";
    }
  | {
      kind: "sagittal";
      /** Torso angle from horizontal (0° flat bench, 30° incline, 85° upright squat, 45° RDL). */
      torsoDeg: number;
      /** Active joint angle label (e.g. "95°", "30°", "150°"). */
      jointAngleLabel: string;
      /** Load vector direction */
      forceDir: "down" | "up" | "pull_back" | "cable_behind";
      support: "floor" | "bench" | "pad_back" | "pad_front";
    }
  | {
      kind: "grip_width";
      /** Ratio relative to biacromial shoulder width (0.7 narrow, 1.0 shoulder, 1.5 wide). */
      widthRatio: number;
      palm: "pronated" | "supinated" | "neutral";
      direction: "push" | "pull_down" | "pull_row";
    }
  | {
      kind: "transverse";
      /** Elbow abduction angle from torso in degrees (15° lats, 45° scapular, 60° upper back). */
      elbowAbductionDeg: number;
      mode: "push" | "pull";
    };

export interface BiomechanicalVariant {
  id: string;
  patternId: AtlasPatternId;
  label: string;
  shortLabel: string;
  angleBadge: string;
  subtitle: string;
  biomechanicalFocus: string;
  romProfile: RomProfile;
  muscleShifts: readonly MuscleShiftItem[];
  jointStress: readonly JointStressItem[];
  cues: readonly [string, string, string];
  recommendedSide: "front" | "back";
  compatibleEquipmentIds: readonly string[];
  diagram: BiomechDiagramSpec;
  poseMode?: BiomechExerciseMode;
  targetAngleDeg?: number;
  chipSummary: string;
  keywords: readonly string[];
}

export interface AtlasPatternGroup {
  id: AtlasPatternId;
  label: string;
  shortLabel: string;
  subtitle: string;
  defaultVariantId: string;
}

export const ATLAS_PATTERN_GROUPS: readonly AtlasPatternGroup[] = [
  {
    id: "squat",
    label: "Sentadilla y Prensa",
    shortLabel: "Sentadilla",
    subtitle: "Posición de barra, plataforma y ángulo de tibia",
    defaultVariantId: "squat_high_bar",
  },
  {
    id: "hinge",
    label: "Bisagra de Cadera",
    shortLabel: "Bisagra",
    subtitle: "Peso muerto, RDL, Sumo y extensión lumbar/glúteo",
    defaultVariantId: "hinge_rdl",
  },
  {
    id: "horizontal_push",
    label: "Empuje Horizontal",
    shortLabel: "Pecho",
    subtitle: "Inclinación de banco, plano escapular y anchura de agarre",
    defaultVariantId: "push_bench_30",
  },
  {
    id: "vertical_push",
    label: "Empuje Vertical",
    shortLabel: "Press Hombro",
    subtitle: "Respaldo 75° vs 90° y trayectoria escapular",
    defaultVariantId: "vpush_75_scapular",
  },
  {
    id: "vertical_pull",
    label: "Tracción Vertical",
    shortLabel: "Jalón / Dom.",
    subtitle: "Agarre prono ancho, neutro MAG y supino",
    defaultVariantId: "vpull_neutral_mag",
  },
  {
    id: "horizontal_pull",
    label: "Tracción Horizontal",
    shortLabel: "Remo",
    subtitle: "Ángulo de codo 15° (dorsal) vs 60° (espalda alta)",
    defaultVariantId: "hpull_elbows_tucked",
  },
  {
    id: "curl",
    label: "Aislamiento Bíceps",
    shortLabel: "Bíceps",
    subtitle: "Posición del hombro: estirado, neutro y predicador",
    defaultVariantId: "curl_bayesian",
  },
  {
    id: "triceps",
    label: "Aislamiento Tríceps",
    shortLabel: "Tríceps",
    subtitle: "Sobre cabeza (cabeza larga) vs polea vertical",
    defaultVariantId: "triceps_overhead_katana",
  },
  {
    id: "shoulders_iso",
    label: "Hombro Lateral y Post.",
    shortLabel: "Hombro Iso.",
    subtitle: "Plano escapular 30° y rotación externa",
    defaultVariantId: "shoulder_lat_cable_30",
  },
  {
    id: "core_leg_iso",
    label: "Core y Máquinas Pierna",
    shortLabel: "Core / Pierna",
    subtitle: "Femoral sentado vs acostado, gemelo y flexión torácica",
    defaultVariantId: "leg_seated_curl",
  },
];

export const BIOMECHANICAL_VARIANTS: readonly BiomechanicalVariant[] = [
  // ======================== 1. SQUAT ========================
  {
    id: "squat_high_bar",
    patternId: "squat",
    label: "Barra Alta / Frontal (Cuádriceps)",
    shortLabel: "Barra Alta / Frontal",
    angleBadge: "Torso 75° · Rodilla 95°",
    subtitle: "Mayor traslación de rodilla y torso erguido",
    biomechanicalFocus:
      "Colocar la barra sobre trapecio superior o deltoides anterior (frontal) mantiene el torso más vertical, aumentando el brazo de momento en rodilla para maximizar cuádriceps con menor carga lumbar.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Cuádriceps", slug: "quadriceps", delta: "+2", role: "primary" },
      { muscle: "Glúteo Mayor", slug: "gluteal", delta: "+1", role: "secondary" },
      { muscle: "Erector Lumbar", slug: "lower-back", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Rodilla", level: "moderate", note: "Alta flexión: requiere movilidad de tobillo o talón elevado." },
      { joint: "Lumbar", level: "low", note: "Torso erguido reduce cizalla en L4-L5." },
    ],
    cues: [
      "Presiona el suelo con el trípode plantar completo sin despegar talones.",
      "Deja viajar las rodillas alineadas sobre el 2°–3° dedo del pie.",
      "En frontal, mantén codos altos apuntando al frente durante toda la subida.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0017", "CG-EQP-0019", "CG-EQP-0055"],
    diagram: { kind: "sagittal", torsoDeg: 76, jointAngleLabel: "95°", forceDir: "down", support: "floor" },
    poseMode: "squat",
    targetAngleDeg: 95,
    chipSummary: "Sentadilla: Barra Alta/Frontal · Enfoque Cuádriceps",
    keywords: ["sentadilla", "frontal", "barra alta", "squat", "cuadriceps", "banco"],
  },
  {
    id: "squat_low_bar",
    patternId: "squat",
    label: "Barra Baja (Fuerza / Cadera)",
    shortLabel: "Barra Baja",
    angleBadge: "Torso 55° · Cadera",
    subtitle: "Mayor bisagra de cadera para mover máxima carga",
    biomechanicalFocus:
      "Bajar la barra 4–5 cm sobre la espina escapular (deltoides posterior) inclina el torso hacia adelante y aumenta el torque sobre glúteo, aductor mayor y cadena posterior.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Glúteo Mayor", slug: "gluteal", delta: "+2", role: "primary" },
      { muscle: "Aductores", slug: "adductors", delta: "+1", role: "secondary" },
      { muscle: "Cuádriceps", slug: "quadriceps", delta: "0", role: "primary" },
    ],
    jointStress: [
      { joint: "Rodilla", level: "low", note: "Menor desplazamiento tibial anterior." },
      { joint: "Lumbar", level: "moderate", note: "Exige bracing abdominal firme en todo el descenso." },
    ],
    cues: [
      "Bloquea la barra sobre el estante del deltoides posterior con muñecas neutras.",
      "Inicia sentándote atrás con cadera y rodillas simultáneamente.",
      "Sube empujando el pecho y la cadera a la misma velocidad (sin buenos días).",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0017", "CG-EQP-0055"],
    diagram: { kind: "sagittal", torsoDeg: 54, jointAngleLabel: "95°", forceDir: "down", support: "floor" },
    poseMode: "squat",
    targetAngleDeg: 95,
    chipSummary: "Sentadilla: Barra Baja · Máxima fuerza y Glúteo",
    keywords: ["barra baja", "low bar", "sentadilla", "fuerza", "powerlifting"],
  },
  {
    id: "squat_press_low_narrow",
    patternId: "squat",
    label: "Prensa / Hack: Pies Bajos y Estrechos",
    shortLabel: "Plataforma Baja",
    angleBadge: "Rodilla 125° · Vasto",
    subtitle: "Aislamiento puro de cuádriceps en plataforma",
    biomechanicalFocus:
      "Bajar los pies en la plataforma maximiza la flexión de rodilla manteniendo la espalda fija, ideal para sobrecargar vasto externo y recto femoral sin fatiga axial.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Cuádriceps", slug: "quadriceps", delta: "+2", role: "primary" },
      { muscle: "Glúteo Mayor", slug: "gluteal", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Rodilla", level: "moderate", note: "Evita que el talón se despegue en el fondo." },
      { joint: "Lumbar", level: "low", note: "Sacro fijo contra el respaldo." },
    ],
    cues: [
      "Coloca pies al ancho de cadera en el tercio inferior sin despegar talón.",
      "Controla la bajada 2 segundos hasta que muslo toque abdomen/pantorrilla.",
      "Detente 1 cm antes de bloquear completamente la rodilla arriba.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0004", "CG-EQP-0006", "CG-EQP-0008", "CG-EQP-0011"],
    diagram: { kind: "footplate", leftX: 38, rightX: 62, y: 72, toeDeg: 6, pressure: "midfoot" },
    poseMode: "squat",
    targetAngleDeg: 95,
    chipSummary: "Plataforma: Pies bajos y estrechos · Cuádriceps",
    keywords: ["prensa", "hack", "pies bajos", "cuadriceps", "plataforma"],
  },
  {
    id: "squat_press_high_sumo",
    patternId: "squat",
    label: "Prensa / Hack: Pies Altos Sumo 35°",
    shortLabel: "Plataforma Sumo Alto",
    angleBadge: "Cadera 125° · Puntas 35°",
    subtitle: "Enfoque máximo en glúteo mayor y aductores",
    biomechanicalFocus:
      "Subir y abrir los pies con puntas a 35° limita el viaje de rodilla y profundiza la flexión y abducción de cadera, transfiriendo el trabajo a glúteo y aductor mayor.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Glúteo Mayor", slug: "gluteal", delta: "+2", role: "primary" },
      { muscle: "Aductores", slug: "adductors", delta: "+2", role: "primary" },
      { muscle: "Isquiotibiales", slug: "hamstring", delta: "+1", role: "secondary" },
      { muscle: "Cuádriceps", slug: "quadriceps", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Rodilla", level: "low", note: "Muy amigable con el tendón rotuliano." },
      { joint: "Cadera", level: "low", note: "Respeta el ángulo natural de fémur (30°–45°)." },
    ],
    cues: [
      "Empuja desde los talones abriendo rodillas en línea con las puntas.",
      "No permitas que la cadera se despegue del asiento en el punto bajo.",
      "Sostén 1 segundo el estiramiento abajo sin rebotar.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0004", "CG-EQP-0006", "CG-EQP-0011", "CG-EQP-0019"],
    diagram: { kind: "footplate", leftX: 21, rightX: 79, y: 26, toeDeg: 35, pressure: "heel" },
    poseMode: "squat",
    targetAngleDeg: 95,
    chipSummary: "Plataforma: Sumo alto 35° · Glúteo y Aductores",
    keywords: ["sumo", "pies altos", "gluteo", "aductores", "prensa"],
  },
  {
    id: "squat_bulgarian_glute",
    patternId: "squat",
    label: "Búlgara / Zancada (Inclinada Glúteo)",
    shortLabel: "Búlgara Glúteo",
    angleBadge: "Torso 65° · Paso largo",
    subtitle: "Paso largo e inclinación ligera para glúteo unilateral",
    biomechanicalFocus:
      "Un paso más largo con tibia casi vertical y torso inclinado 20–25° al frente multiplica la flexión de cadera sobre la pierna delantera, aislando el glúteo mayor y medio.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Glúteo Mayor y Medio", slug: "gluteal", delta: "+2", role: "primary" },
      { muscle: "Isquiotibiales", slug: "hamstring", delta: "+1", role: "secondary" },
      { muscle: "Cuádriceps", slug: "quadriceps", delta: "0", role: "secondary" },
    ],
    jointStress: [
      { joint: "Rodilla", level: "low", note: "Tibia vertical minimiza presión patelar." },
      { joint: "Lumbar", level: "low", note: "Carga dividida reduce estrés axial a la mitad." },
    ],
    cues: [
      "Inclina el pecho ~20° hacia la rodilla delantera con espalda neutra.",
      "Baja en diagonal atrás buscando estirar el glúteo delantero.",
      "Sube empujando el talón delantero sin impulsarte con la pierna trasera.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0036", "CG-EQP-0062", "CG-EQP-0019"],
    diagram: { kind: "sagittal", torsoDeg: 65, jointAngleLabel: "96°", forceDir: "down", support: "floor" },
    poseMode: "lunge",
    targetAngleDeg: 96,
    chipSummary: "Búlgara: Paso largo inclinado · Glúteo unilateral",
    keywords: ["bulgara", "zancada", "desplante", "unilateral", "gluteo", "lunge"],
  },

  // ======================== 2. HINGE ========================
  {
    id: "hinge_rdl",
    patternId: "hinge",
    label: "Peso Muerto Rumano (RDL · Isquios)",
    shortLabel: "RDL Isquios",
    angleBadge: "Rodilla 160° · Cadera",
    subtitle: "Rodillas semirrígidas para estiramiento máximo de isquiotibiales",
    biomechanicalFocus:
      "Mantener una microflexión fija de rodilla (~15°–20°) mientras la cadera retrocede horizontalmente carga los isquiotibiales y glúteos en su longitud máxima.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Isquiotibiales", slug: "hamstring", delta: "+2", role: "primary" },
      { muscle: "Glúteo Mayor", slug: "gluteal", delta: "+1", role: "primary" },
      { muscle: "Lumbar", slug: "lower-back", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Lumbar", level: "moderate", note: "Detén la bajada en cuanto la cadera deje de viajar atrás." },
      { joint: "Rodilla", level: "low", note: "Sin flexión profunda ni carga patelar." },
    ],
    cues: [
      "Desliza la barra o mancuernas rozando muslos y espinillas (nunca separadas).",
      "Empuja la cadera hacia la pared trasera sin doblar más las rodillas.",
      "Detente a mitad de espinilla y contrae glúteos para regresar vertical.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0055", "CG-EQP-0036", "CG-EQP-0019"],
    diagram: { kind: "sagittal", torsoDeg: 35, jointAngleLabel: "108°", forceDir: "down", support: "floor" },
    poseMode: "hinge",
    targetAngleDeg: 108,
    chipSummary: "Bisagra: RDL rodillas semirrígidas · Isquios y Glúteo",
    keywords: ["rdl", "rumano", "peso muerto", "isquios", "femoral", "bisagra", "deadlift"],
  },
  {
    id: "hinge_conventional",
    patternId: "hinge",
    label: "Peso Muerto Convencional",
    shortLabel: "Convencional",
    angleBadge: "Pies cadera · Tirón",
    subtitle: "Cadena posterior completa y erectores espinales",
    biomechanicalFocus:
      "Pies al ancho de cadera con manos por fuera de rodillas crean el máximo recorrido vertical y demanda sobre erectores espinales, dorsales, glúteo e isquiotibiales.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Erector Lumbar", slug: "lower-back", delta: "+2", role: "primary" },
      { muscle: "Glúteo Mayor", slug: "gluteal", delta: "+2", role: "primary" },
      { muscle: "Isquiotibiales", slug: "hamstring", delta: "+1", role: "secondary" },
      { muscle: "Dorsales / Trapecio", slug: "upper-back", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Lumbar", level: "high", note: "Requiere columna neutra rígida y activar dorsales antes de despegar." },
      { joint: "Rodilla", level: "low", note: "Carga principal sobre cadera." },
    ],
    cues: [
      "Alinea la barra exactamente sobre la mitad del pie (cordones).",
      "Tensa dorsales ('aplasta naranjas en axilas') y quita la holgura antes de jalar.",
      "Empuja el piso con las piernas y bloquea cadera sin hiperextender la espalda.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0055", "CG-EQP-0060", "CG-EQP-0054"],
    diagram: { kind: "sagittal", torsoDeg: 42, jointAngleLabel: "105°", forceDir: "down", support: "floor" },
    poseMode: "hinge",
    targetAngleDeg: 108,
    chipSummary: "Peso Muerto: Convencional · Cadena posterior total",
    keywords: ["peso muerto", "convencional", "deadlift", "espalda baja", "cadena posterior"],
  },
  {
    id: "hinge_sumo_trap",
    patternId: "hinge",
    label: "Peso Muerto Sumo / Barra Hexagonal",
    shortLabel: "Sumo / Hexagonal",
    angleBadge: "Torso +vertical · Menos lumbar",
    subtitle: "Menor cizalla lumbar, mayor cuádriceps y aductores",
    biomechanicalFocus:
      "Abrir la postura (sumo) o centrar la carga al costado (Barra Hexagonal) acerca el centro de masa a la cadera, reduciendo la palanca lumbar hasta un 20%.",
    romProfile: "midrange",
    muscleShifts: [
      { muscle: "Aductores / Glúteo", slug: "adductors", delta: "+2", role: "primary" },
      { muscle: "Cuádriceps", slug: "quadriceps", delta: "+1", role: "secondary" },
      { muscle: "Erector Lumbar", slug: "lower-back", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Lumbar", level: "low", note: "Torso más erguido protege discos intervertebrales." },
      { joint: "Cadera", level: "moderate", note: "En sumo, rota rodillas hacia afuera todo el recorrido." },
    ],
    cues: [
      "En Barra Hexagonal usa asas altas para menos estrés lumbar o bajas para más rango.",
      "En Sumo, abre rodillas hacia los lados manteniendo espinillas verticales.",
      "Empuja el piso hacia afuera ('separa el suelo con tus pies') al iniciar.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0054", "CG-EQP-0055", "CG-EQP-0060"],
    diagram: { kind: "sagittal", torsoDeg: 62, jointAngleLabel: "110°", forceDir: "down", support: "floor" },
    poseMode: "hinge",
    targetAngleDeg: 108,
    chipSummary: "Bisagra: Sumo / Barra Hexagonal · Menos lumbar",
    keywords: ["sumo", "hexagonal", "trap bar", "peso muerto", "lumbar"],
  },

  // ======================== 3. HORIZONTAL PUSH ========================
  {
    id: "push_bench_flat_45",
    patternId: "horizontal_push",
    label: "Banco Plano 0° · Codos 45° (Escapular)",
    shortLabel: "Plano 0° · Codos 45°",
    angleBadge: "0° · Codos 45°",
    subtitle: "Equilibrio óptimo pectoral medio y seguridad de hombro",
    biomechanicalFocus:
      "Bajar con los codos a 45° respecto al torso alinea las fibras esternocostales del pectoral y libera espacio subacromial frente a abrir codos a 90°.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Pectoral Medio", slug: "chest", delta: "+2", role: "primary" },
      { muscle: "Tríceps", slug: "triceps", delta: "+1", role: "secondary" },
      { muscle: "Deltoides Anterior", slug: "deltoids", delta: "0", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Codos a 45° previenen pinzamiento subacromial." },
      { joint: "Muñeca", level: "low", note: "Alinea muñeca recta sobre el codo." },
    ],
    cues: [
      "Retrae y deprime escápulas creando un ligero arco torácico estable.",
      "Baja la barra controlada hacia la línea media-baja del esternón (codos ~45°).",
      "Empuja en ligera curva hacia arriba y atrás sin despegar los hombros del banco.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0029", "CG-EQP-0033", "CG-EQP-0036", "CG-EQP-0019"],
    diagram: { kind: "transverse", elbowAbductionDeg: 45, mode: "push" },
    poseMode: "push",
    targetAngleDeg: 90,
    chipSummary: "Press Plano 0° · Codos 45° (Pectoral medio seguro)",
    keywords: ["press banca", "pecho plano", "bench", "lagartijas", "empuje"],
  },
  {
    id: "push_bench_30",
    patternId: "horizontal_push",
    label: "Banco Inclinado 30° (Pectoral Superior)",
    shortLabel: "Inclinado 30°",
    angleBadge: "30° Clavicular",
    subtitle: "Máxima activación del haz clavicular sin que domine el hombro",
    biomechanicalFocus:
      "A 30° la línea de empuje coincide con la dirección anatómica de las fibras claviculares superiores; subir a 45°+ transfiere protagonismo al deltoides anterior.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Pectoral Superior", slug: "chest", delta: "+2", role: "primary" },
      { muscle: "Deltoides Anterior", slug: "deltoids", delta: "+1", role: "secondary" },
      { muscle: "Tríceps", slug: "triceps", delta: "0", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Ángulo óptimo que evita sobrecarga del manguito." },
    ],
    cues: [
      "Coloca el respaldo en el 2°–3° punto (~30°), no a 45°.",
      "Baja la barra/mancuernas hacia la parte alta del pecho (debajo de clavículas).",
      "Mantén glúteos y escápulas firmes en el banco; pies anclados en el suelo.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0016", "CG-EQP-0062", "CG-EQP-0036", "CG-EQP-0019"],
    diagram: { kind: "sagittal", torsoDeg: 30, jointAngleLabel: "30°", forceDir: "up", support: "bench" },
    poseMode: "push",
    targetAngleDeg: 90,
    chipSummary: "Banco Inclinado 30° · Enfoque Pectoral Superior",
    keywords: ["inclinado", "30", "pecho superior", "clavicular", "press"],
  },
  {
    id: "push_close_neutral",
    patternId: "horizontal_push",
    label: "Agarre Cerrado / Neutro (Tríceps + Pecho)",
    shortLabel: "Cerrado / Neutro",
    angleBadge: "1.0x Hombros · Codos 25°",
    subtitle: "Mayor recorrido de codo y alivio articular de hombro",
    biomechanicalFocus:
      "Estrechar el agarre al ancho de hombros (o usar agarre neutro con mancuernas/barra romana) incrementa la flexión de codo para enfatizar tríceps y protege hombros sensibles.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Tríceps", slug: "triceps", delta: "+2", role: "primary" },
      { muscle: "Pectoral Interno", slug: "chest", delta: "+1", role: "secondary" },
      { muscle: "Deltoides Anterior", slug: "deltoids", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Agarre neutro reduce rotación interna del húmero." },
      { joint: "Muñeca", level: "low", note: "Evita cerrar menos del ancho de hombros en barra recta." },
    ],
    cues: [
      "Agarra al ancho exacto de tus hombros (no juntes las manos al centro).",
      "Mantén los codos cerca de las costillas (20°–30°) al descender.",
      "Extiende con intención desde los tríceps bloqueando suavemente arriba.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0029", "CG-EQP-0053", "CG-EQP-0036", "CG-EQP-0020"],
    diagram: { kind: "grip_width", widthRatio: 0.9, palm: "neutral", direction: "push" },
    poseMode: "push",
    targetAngleDeg: 90,
    chipSummary: "Empuje: Agarre cerrado/neutro · Tríceps y hombro seguro",
    keywords: ["cerrado", "neutro", "triceps", "fondos", "romana"],
  },

  // ======================== 4. VERTICAL PUSH ========================
  {
    id: "vpush_75_scapular",
    patternId: "vertical_push",
    label: "Press Hombro 75° · Plano Escapular",
    shortLabel: "75° Plano Escapular",
    angleBadge: "75° · Codos 30° frente",
    subtitle: "Máxima fuerza de deltoides sin arqueo lumbar",
    biomechanicalFocus:
      "Un respaldo ligeramente reclinado a 75°–80° con codos 30° por delante del plano frontal alinea perfectamente la cabeza humeral dentro de la glenoide.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Deltoides Anterior y Medio", slug: "deltoids", delta: "+2", role: "primary" },
      { muscle: "Tríceps", slug: "triceps", delta: "+1", role: "secondary" },
      { muscle: "Pectoral Clavicular", slug: "chest", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Plano escapular evita choque del supraespinoso." },
      { joint: "Lumbar", level: "low", note: "Respaldo a 75° evita hiperextensión compensatoria." },
    ],
    cues: [
      "Coloca el banco un punto antes de 90° (~75°–80°).",
      "Lleva los codos ligeramente adelantados (30°), nunca completamente en cruz.",
      "Baja hasta la altura de orejas/mentón y extiende vertical sobre los hombros.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0024", "CG-EQP-0062", "CG-EQP-0036", "CG-EQP-0019"],
    diagram: { kind: "sagittal", torsoDeg: 75, jointAngleLabel: "75°", forceDir: "up", support: "bench" },
    poseMode: "overhead_press",
    targetAngleDeg: 156,
    chipSummary: "Press Hombro: 75° plano escapular · Hombro seguro",
    keywords: ["militar", "press hombro", "overhead", "arnold", "deltoides"],
  },
  {
    id: "vpush_standing_strict",
    patternId: "vertical_push",
    label: "Press Militar de Pie Estricto",
    shortLabel: "Militar de Pie",
    angleBadge: "90° · Core activo",
    subtitle: "Fuerza vertical pura + estabilidad de core y glúteos",
    biomechanicalFocus:
      "Presionar de pie con barra exige compresión total de core y glúteos, transfiriendo fuerza vertical desde el suelo hasta el bloqueo sobre la coronilla.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Deltoides Anterior", slug: "deltoids", delta: "+2", role: "primary" },
      { muscle: "Core / Abdomen", slug: "abs", delta: "+2", role: "secondary" },
      { muscle: "Tríceps", slug: "triceps", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Lumbar", level: "moderate", note: "Aprieta glúteos y costillas abajo para no arquear." },
    ],
    cues: [
      "Aprieta glúteos y abdomen fuerte antes de despegar la barra de clavículas.",
      "Retira ligeramente la barbilla para que la barra suba en línea recta.",
      "Mete la cabeza ('asómate por la ventana') al bloquear arriba.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0017", "CG-EQP-0055", "CG-EQP-0036"],
    diagram: { kind: "sagittal", torsoDeg: 88, jointAngleLabel: "156°", forceDir: "up", support: "floor" },
    poseMode: "overhead_press",
    targetAngleDeg: 156,
    chipSummary: "Press Militar de pie · Core bloqueado",
    keywords: ["militar", "pie", "barra", "overhead", "hombro"],
  },

  // ======================== 5. VERTICAL PULL ========================
  {
    id: "vpull_wide_pronated",
    patternId: "vertical_pull",
    label: "Jalón / Dominada Prono Ancho (1.5x)",
    shortLabel: "Prono Ancho 1.5x",
    angleBadge: "1.5x · Amplitud V-Taper",
    subtitle: "Enfoque en dorsal superior y redondo mayor (anchura)",
    biomechanicalFocus:
      "Agarrar a 1.3–1.5x el ancho de hombros coloca el húmero en abducción frontal, maximizando el reclutamiento del redondo mayor y las fibras superiores del dorsal.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Dorsal Superior / Redondo", slug: "upper-back", delta: "+2", role: "primary" },
      { muscle: "Bíceps", slug: "biceps", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "moderate", note: "Evita abrir demasiado (máx 1.5x hombros) o jalar tras nuca." },
    ],
    cues: [
      "Inicia deprimiendo escápulas antes de flexionar los codos.",
      "Dirige los codos hacia abajo y ligeramente adelante (plano escapular).",
      "Lleva la barra hasta la clavícula manteniendo el torso ~15° atrás.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0018", "CG-EQP-0041", "CG-EQP-0051", "CG-EQP-0032"],
    diagram: { kind: "grip_width", widthRatio: 1.5, palm: "pronated", direction: "pull_down" },
    poseMode: "pulldown",
    targetAngleDeg: 78,
    chipSummary: "Jalón: Prono ancho 1.5x · Amplitud dorsal",
    keywords: ["jalon", "pulldown", "dominadas", "prono", "ancho", "espalda"],
  },
  {
    id: "vpull_neutral_mag",
    patternId: "vertical_pull",
    label: "Jalón Neutro Anatómico / Triángulo",
    shortLabel: "Neutro / Triángulo",
    angleBadge: "1.0x Neutro · Dorsal Iliaco",
    subtitle: "Extensión pura de hombro para densidad de dorsal bajo",
    biomechanicalFocus:
      "Las palmas enfrentadas (neutro) al ancho de hombros o con triángulo V alinean el húmero en el plano sagital, estirando al máximo las fibras iliacas bajas del dorsal.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Dorsal Ancho (Iliaco)", slug: "upper-back", delta: "+2", role: "primary" },
      { muscle: "Braquial / Antebrazo", slug: "forearm", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Posición anatómica más cómoda y sostenible." },
      { joint: "Codo", level: "low", note: "Elimina tensión en epicóndilo medial." },
    ],
    cues: [
      "Permite una elevación escapular controlada arriba para estirar el dorsal.",
      "Jala llevando los codos hacia tus bolsillos (no hacia atrás de la espalda).",
      "Pausa 1 segundo al nivel del esternón sin balancear el torso.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0018", "CG-EQP-0044", "CG-EQP-0049", "CG-EQP-0043"],
    diagram: { kind: "grip_width", widthRatio: 0.9, palm: "neutral", direction: "pull_down" },
    poseMode: "pulldown",
    targetAngleDeg: 78,
    chipSummary: "Jalón: Neutro/Triángulo · Dorsal bajo sin estrés de hombro",
    keywords: ["neutro", "triangulo", "cerrado", "mag", "jalon", "dorsal"],
  },
  {
    id: "vpull_supinated",
    patternId: "vertical_pull",
    label: "Jalón / Dominada Supino (Chin-Up)",
    shortLabel: "Supino (Chin-Up)",
    angleBadge: "1.0x Supino · Dorsal + Bíceps",
    subtitle: "Palmas hacia ti para máxima fuerza combinada dorsal-bíceps",
    biomechanicalFocus:
      "La supinación coloca al bíceps braquial en su mejor ventaja mecánica junto a la extensión sagital de hombro del dorsal, permitiendo mover mayores cargas.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Dorsal Ancho", slug: "upper-back", delta: "+2", role: "primary" },
      { muscle: "Bíceps Braquial", slug: "biceps", delta: "+2", role: "primary" },
    ],
    jointStress: [
      { joint: "Muñeca", level: "low", note: "Usa anchura exacta de hombros (no más ancho)." },
    ],
    cues: [
      "Agarra al ancho de hombros con palmas mirándote.",
      "Saca el pecho hacia la barra manteniendo los codos apuntando al frente.",
      "Controla la excéntrica 2–3 segundos hasta extender brazos sin colgar pasivo.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0018", "CG-EQP-0051", "CG-EQP-0032", "CG-EQP-0037"],
    diagram: { kind: "grip_width", widthRatio: 1.0, palm: "supinated", direction: "pull_down" },
    poseMode: "pulldown",
    targetAngleDeg: 78,
    chipSummary: "Jalón/Dominada: Supino · Dorsal + Bíceps",
    keywords: ["supino", "chin up", "dominada", "jalon", "biceps"],
  },

  // ======================== 6. HORIZONTAL PULL ========================
  {
    id: "hpull_elbows_tucked",
    patternId: "horizontal_pull",
    label: "Remo Codos Pegados 15° (Dorsal Ancho)",
    shortLabel: "Codos 15° · Dorsal",
    angleBadge: "Codos 15° · A la cadera",
    subtitle: "Trayectoria baja pegada a costillas para dorsal",
    biomechanicalFocus:
      "Mantener el codo pegado al torso (15°) y jalar hacia el ombligo/cadera alinea la fuerza con el dorsal ancho y limita la retracción excesiva del trapecio.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Dorsal Ancho", slug: "upper-back", delta: "+2", role: "primary" },
      { muscle: "Bíceps / Braquial", slug: "biceps", delta: "+1", role: "secondary" },
      { muscle: "Trapecio Medio", slug: "trapezius", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Extensión sagital libre de pinzamiento." },
    ],
    cues: [
      "Usa agarre neutro o estrecho y lleva el maneral hacia el ombligo/cadera.",
      "Detén el codo al ras del torso (pasar mucho más atrás rota el hombro al frente).",
      "Estira el brazo hacia adelante al final de cada rep sin encorvar lumbar.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0012", "CG-EQP-0010", "CG-EQP-0021", "CG-EQP-0036"],
    diagram: { kind: "transverse", elbowAbductionDeg: 18, mode: "pull" },
    poseMode: "row",
    targetAngleDeg: 82,
    chipSummary: "Remo: Codos pegados 15° · Enfoque Dorsal",
    keywords: ["remo", "row", "dorsal", "polea baja", "codos pegados"],
  },
  {
    id: "hpull_elbows_flared",
    patternId: "horizontal_pull",
    label: "Remo Codos Abiertos 60° (Espalda Alta)",
    shortLabel: "Codos 60° · Espalda Alta",
    angleBadge: "Codos 60° · Al esternón",
    subtitle: "Densidad de trapecio medio, romboides y deltoides posterior",
    biomechanicalFocus:
      "Abducir los codos a 55°–65° y jalar hacia la parte media del pecho transfiere el torque a romboides, trapecio medio/inferior y deltoides posterior.",
    romProfile: "shortened",
    muscleShifts: [
      { muscle: "Trapecio Medio / Romboides", slug: "trapezius", delta: "+2", role: "primary" },
      { muscle: "Deltoides Posterior", slug: "deltoids", delta: "+2", role: "primary" },
      { muscle: "Dorsal Ancho", slug: "upper-back", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Fortalece retractores escapulares y mejora postura." },
    ],
    cues: [
      "Usa agarre prono ancho o barra T superior con pecho apoyado.",
      "Abre codos a ~60° jalando hacia el esternón y junta escápulas 1 segundo.",
      "Deja que las escápulas se separen (protracción controlada) en la fase excéntrica.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0010", "CG-EQP-0021", "CG-EQP-0012", "CG-EQP-0043"],
    diagram: { kind: "transverse", elbowAbductionDeg: 60, mode: "pull" },
    poseMode: "row",
    targetAngleDeg: 82,
    chipSummary: "Remo: Codos 60° · Trapecio, Romboides y Deltoides Post.",
    keywords: ["remo", "espalda alta", "trapecio", "romboides", "remo t", "pecho apoyado"],
  },

  // ======================== 7. CURL ========================
  {
    id: "curl_bayesian",
    patternId: "curl",
    label: "Curl Hombro Extendido (Bayesian / Inclinado)",
    shortLabel: "Bayesian / Inclinado",
    angleBadge: "Hombro -30° · Cabeza Larga",
    subtitle: "Máximo estiramiento biarticular del bíceps",
    biomechanicalFocus:
      "Llevar el brazo por detrás del torso (polea baja o banco 45°) pre-estira la cabeza larga del bíceps que cruza el hombro, maximizando la tensión en estiramiento.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Bíceps (Cabeza Larga)", slug: "biceps", delta: "+2", role: "primary" },
      { muscle: "Braquial", slug: "forearm", delta: "0", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Evita hiperextensión excesiva; basta 25°–35° atrás." },
    ],
    cues: [
      "Da un paso adelante frente a la polea baja para fijar el codo atrás.",
      "Mantén el codo quieto atrás: no lo adelantes al subir la mano.",
      "Controla la bajada completa sintiendo el estiramiento del bíceps.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0022", "CG-EQP-0040", "CG-EQP-0062", "CG-EQP-0036"],
    diagram: { kind: "sagittal", torsoDeg: 78, jointAngleLabel: "58°", forceDir: "cable_behind", support: "floor" },
    poseMode: "curl",
    targetAngleDeg: 58,
    chipSummary: "Curl: Hombro atrás (Bayesian/Inclinado) · Cabeza larga",
    keywords: ["curl", "bayesian", "inclinado", "biceps", "cabeza larga"],
  },
  {
    id: "curl_preacher_hammer",
    patternId: "curl",
    label: "Curl Predicador / Martillo (Braquial y Corta)",
    shortLabel: "Predicador / Martillo",
    angleBadge: "Hombro +45° · Cero impulso",
    subtitle: "Brazo adelantado o agarre neutro para braquial y grosor",
    biomechanicalFocus:
      "Apoyar el brazo al frente en Banco Scott elimina todo balanceo y carga el primer tercio de la flexión; el agarre neutro (martillo) desplaza tensión al braquial y braquiorradial.",
    romProfile: "midrange",
    muscleShifts: [
      { muscle: "Bíceps (Cabeza Corta)", slug: "biceps", delta: "+2", role: "primary" },
      { muscle: "Braquial / Antebrazo", slug: "forearm", delta: "+2", role: "primary" },
    ],
    jointStress: [
      { joint: "Codo", level: "moderate", note: "No dejes caer la carga rápido en la extensión final del Scott." },
    ],
    cues: [
      "Pega axilas al borde superior del cojín sin levantar los hombros.",
      "En barra Z mantén muñecas neutras; en martillo pulgares arriba.",
      "Detén el descenso con mínima microflexión bajo tensión continua.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0013", "CG-EQP-0023", "CG-EQP-0052", "CG-EQP-0036"],
    diagram: { kind: "sagittal", torsoDeg: 68, jointAngleLabel: "58°", forceDir: "up", support: "pad_front" },
    poseMode: "curl",
    targetAngleDeg: 58,
    chipSummary: "Curl: Predicador / Martillo · Braquial sin impulso",
    keywords: ["predicador", "scott", "martillo", "barra z", "braquial", "curl"],
  },

  // ======================== 8. TRICEPS ========================
  {
    id: "triceps_overhead_katana",
    patternId: "triceps",
    label: "Tríceps Sobre Cabeza / Katana (Cabeza Larga)",
    shortLabel: "Sobre Cabeza / Katana",
    angleBadge: "Hombro 150° · Estiramiento",
    subtitle: "Mayor hipertrofia comprobada para la cabeza larga del tríceps",
    biomechanicalFocus:
      "Elevar el hombro a 140°–160° elonga la cabeza larga (biarticular) a su punto óptimo de tensión-longitud, generando hasta 40% más estímulo hipertrófico que solo empujes abajo.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Tríceps (Cabeza Larga)", slug: "triceps", delta: "+2", role: "primary" },
      { muscle: "Cabeza Medial / Lateral", slug: "triceps", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Codo", level: "moderate", note: "Usa cuerda o barra Z para alinear muñeca y codo." },
    ],
    cues: [
      "Fija los codos apuntando en ligera diagonal al frente, sin abrirlos en exceso.",
      "Permite flexión profunda de codo detrás de la cabeza (estiramiento real).",
      "Extiende completo controlando el regreso sin arquear la zona lumbar.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0022", "CG-EQP-0038", "CG-EQP-0052", "CG-EQP-0036"],
    diagram: { kind: "sagittal", torsoDeg: 75, jointAngleLabel: "154°", forceDir: "cable_behind", support: "floor" },
    poseMode: "triceps_extension",
    targetAngleDeg: 154,
    chipSummary: "Tríceps: Sobre cabeza/Katana · Cabeza larga",
    keywords: ["triceps", "katana", "copa", "frances", "sobre cabeza", "cuerda"],
  },
  {
    id: "triceps_pushdown",
    patternId: "triceps",
    label: "Pushdown Polea (Cuerda / Maneral V)",
    shortLabel: "Pushdown Polea",
    angleBadge: "Hombro 0° · Lateral/Medial",
    subtitle: "Alta estabilidad para cabezas lateral y medial",
    biomechanicalFocus:
      "Con los brazos al costado del torso, la cabeza lateral y medial asumen el mayor torque; la cuerda permite abrir al final para máxima contracción y el maneral V tolera más carga.",
    romProfile: "shortened",
    muscleShifts: [
      { muscle: "Tríceps (Lateral / Medial)", slug: "triceps", delta: "+2", role: "primary" },
      { muscle: "Cabeza Larga", slug: "triceps", delta: "0", role: "secondary" },
    ],
    jointStress: [
      { joint: "Codo", level: "low", note: "Muy estable y amigable para calentar o rematar." },
    ],
    cues: [
      "Inclina el torso ~10° al frente y clava los codos pegados a las costillas.",
      "Sube hasta ~100° de flexión de codo sin dejar que los hombros se suban.",
      "Extiende firme abajo y sostén 0.5 s la contracción terminal.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0022", "CG-EQP-0038", "CG-EQP-0042", "CG-EQP-0046"],
    diagram: { kind: "grip_width", widthRatio: 0.7, palm: "neutral", direction: "pull_down" },
    poseMode: "triceps_extension",
    targetAngleDeg: 154,
    chipSummary: "Tríceps: Pushdown polea · Cabeza lateral/medial",
    keywords: ["pushdown", "polea", "triceps", "maneral v", "extension"],
  },

  // ======================== 9. SHOULDERS ISO ========================
  {
    id: "shoulder_lat_cable_30",
    patternId: "shoulders_iso",
    label: "Elevación Lateral Polea · Plano Escapular 30°",
    shortLabel: "Lateral Polea 30°",
    angleBadge: "Polea cadera · 30° frente",
    subtitle: "Tensión constante desde el inicio del recorrido",
    biomechanicalFocus:
      "Ajustar la polea a la altura de la cadera/muñeca y elevar en el plano escapular (30° hacia adelante) entrega tensión máxima en estiramiento donde la mancuerna tiene torque cero.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Deltoides Lateral", slug: "deltoids", delta: "+2", role: "primary" },
      { muscle: "Trapecio Superior", slug: "trapezius", delta: "-1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Plano 30° elimina pinzamiento del manguito rotador." },
    ],
    cues: [
      "Coloca la polea a la altura de tu cadera (no en el suelo) para máxima tensión inicial.",
      "Piensa en empujar la mano LEJOS hacia la pared lateral, no hacia el techo.",
      "Sube hasta paralelo al hombro (75°–85°) con trapecio relajado.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0022", "CG-EQP-0040", "CG-EQP-0036"],
    diagram: { kind: "transverse", elbowAbductionDeg: 60, mode: "push" },
    poseMode: "lateral_raise",
    targetAngleDeg: 78,
    chipSummary: "Hombro: Elevación lateral 30° · Deltoides medio",
    keywords: ["lateral", "elevacion", "vuelos", "deltoides", "hombro", "polea"],
  },
  {
    id: "shoulder_rear_facepull",
    patternId: "shoulders_iso",
    label: "Deltoides Posterior (Face Pull / Peck Deck Inv.)",
    shortLabel: "Face Pull / Post.",
    angleBadge: "Rot. externa · Postura",
    subtitle: "Salud de hombro y deltoides posterior sin trampa de trapecio",
    biomechanicalFocus:
      "La abducción horizontal en Peck Deck inverso (brazo semiextendido empujando hacia los lados) o Face Pull con rotación externa aísla el deltoides posterior y manguito externo.",
    romProfile: "shortened",
    muscleShifts: [
      { muscle: "Deltoides Posterior", slug: "deltoids", delta: "+2", role: "primary" },
      { muscle: "Trapecio Medio / Rotadores", slug: "trapezius", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Hombro", level: "low", note: "Preventivo clave para equilibrar empujes de pecho." },
    ],
    cues: [
      "En Peck Deck inverso, lleva los brazos en arco amplio hacia afuera (no juntes escápulas al máximo).",
      "En Face Pull, tira la cuerda hacia tu frente llevando pulgares atrás.",
      "Usa carga moderada con pausa de 1 segundo en contracción.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0009", "CG-EQP-0022", "CG-EQP-0038"],
    diagram: { kind: "transverse", elbowAbductionDeg: 65, mode: "pull" },
    poseMode: "row",
    targetAngleDeg: 82,
    chipSummary: "Hombro Post.: Face Pull / Peck Deck inverso",
    keywords: ["face pull", "peck deck", "pajaros", "posterior", "hombro"],
  },

  // ======================== 10. CORE & LEG ISO ========================
  {
    id: "leg_seated_curl",
    patternId: "core_leg_iso",
    label: "Curl Femoral Sentado vs Acostado",
    shortLabel: "Femoral Sentado",
    angleBadge: "Cadera 90° · Estirado",
    subtitle: "Mayor hipertrofia de isquiotibiales por pre-estiramiento de cadera",
    biomechanicalFocus:
      "Al estar sentado con la cadera flexionada a ~90°, los isquiotibiales (biarticulares) arrancan pre-estirados, produciendo mayor crecimiento comprobado que en curl acostado.",
    romProfile: "stretched",
    muscleShifts: [
      { muscle: "Isquiotibiales (Semitend./Bíceps Fem.)", slug: "hamstring", delta: "+2", role: "primary" },
      { muscle: "Gastrocnemio", slug: "calves", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Rodilla", level: "low", note: "Alinea el eje de la máquina con el centro de tu rodilla." },
    ],
    cues: [
      "Fija el rodillo superior bien firme sobre tus muslos para bloquear la pelvis.",
      "Inclina ligeramente el torso hacia adelante para potenciar el estiramiento.",
      "Flexiona completo hasta atrás y controla 2 segundos la vuelta.",
    ],
    recommendedSide: "back",
    compatibleEquipmentIds: ["CG-EQP-0002", "CG-EQP-0003"],
    diagram: { kind: "sagittal", torsoDeg: 82, jointAngleLabel: "90°", forceDir: "pull_back", support: "pad_back" },
    chipSummary: "Femoral Sentado: Cadera 90° · Máximo estiramiento",
    keywords: ["femoral", "curl femoral", "isquios", "sentado", "acostado"],
  },
  {
    id: "core_thoracic_crunch",
    patternId: "core_leg_iso",
    label: "Crunch Polea / Máquina (Flexión Torácica)",
    shortLabel: "Crunch Torácico",
    angleBadge: "Costillas → Pelvis",
    subtitle: "Aislamiento real de recto abdominal sin robar con flexores de cadera",
    biomechanicalFocus:
      "El recto abdominal flexiona la columna lumbar-torácica, no la cadera. Fijar la cadera y enrollar costillas hacia la pelvis multiplica el estímulo abdominal.",
    romProfile: "full",
    muscleShifts: [
      { muscle: "Recto Abdominal", slug: "abs", delta: "+2", role: "primary" },
      { muscle: "Oblicuos", slug: "obliques", delta: "+1", role: "secondary" },
    ],
    jointStress: [
      { joint: "Lumbar", level: "low", note: "Movimiento controlado sin tirones bruscos." },
    ],
    cues: [
      "Mantén la cadera quieta (no te sientes sobre los talones al bajar).",
      "Exhala fuerte mientras enrollas el esternón hacia el pubis.",
      "Sostén 1 segundo la contracción abajo y estira lento arriba.",
    ],
    recommendedSide: "front",
    compatibleEquipmentIds: ["CG-EQP-0014", "CG-EQP-0022", "CG-EQP-0038", "CG-EQP-0028"],
    diagram: { kind: "sagittal", torsoDeg: 65, jointAngleLabel: "45°", forceDir: "down", support: "floor" },
    chipSummary: "Core: Flexión torácica · Costillas hacia pelvis",
    keywords: ["abdomen", "abs", "crunch", "core", "oblicuos", "pallof"],
  },
];

function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** Resolves the exact pattern & best starting variant for any active exercise or machine context. */
export function resolveBiomechanicsContext(
  context?: BiomechanicsContextInput | null,
): { patternId: AtlasPatternId; variantId: string } {
  if (!context) {
    return { patternId: "squat", variantId: "squat_high_bar" };
  }

  const eq = (context.equipmentId ?? "").toUpperCase();
  const pat = normalizeSearch(context.movementPattern ?? "");
  const name = normalizeSearch(context.exerciseName ?? "");
  const body = normalizeSearch(`${context.bodyPart ?? ""} ${context.muscleGroup ?? ""}`);

  // 1. Direct equipment match
  if (eq === "CG-EQP-0002" || eq === "CG-EQP-0003") {
    return { patternId: "core_leg_iso", variantId: "leg_seated_curl" };
  }
  if (eq === "CG-EQP-0004" || eq === "CG-EQP-0006" || eq === "CG-EQP-0008" || eq === "CG-EQP-0011") {
    return { patternId: "squat", variantId: "squat_press_low_narrow" };
  }
  if (eq === "CG-EQP-0014" || eq === "CG-EQP-0028") {
    return { patternId: "core_leg_iso", variantId: "core_thoracic_crunch" };
  }
  if (eq === "CG-EQP-0016") {
    return { patternId: "horizontal_push", variantId: "push_bench_30" };
  }
  if (eq === "CG-EQP-0029" || eq === "CG-EQP-0033") {
    return { patternId: "horizontal_push", variantId: "push_bench_flat_45" };
  }
  if (eq === "CG-EQP-0024") {
    return { patternId: "vertical_push", variantId: "vpush_75_scapular" };
  }
  if (eq === "CG-EQP-0018" || eq === "CG-EQP-0051") {
    return { patternId: "vertical_pull", variantId: "vpull_neutral_mag" };
  }
  if (eq === "CG-EQP-0010" || eq === "CG-EQP-0012" || eq === "CG-EQP-0021") {
    return { patternId: "horizontal_pull", variantId: "hpull_elbows_tucked" };
  }
  if (eq === "CG-EQP-0013" || eq === "CG-EQP-0023") {
    return { patternId: "curl", variantId: "curl_preacher_hammer" };
  }

  // 2. Specific exercise name match
  if (/(bulgar|zancad|desplante|lunge|split)/.test(name)) {
    return { patternId: "squat", variantId: "squat_bulgarian_glute" };
  }
  if (/(prensa|hack|leg press)/.test(name)) {
    return { patternId: "squat", variantId: "squat_press_low_narrow" };
  }
  if (/(sentadilla|squat)/.test(name)) {
    if (/(baja|low bar)/.test(name)) return { patternId: "squat", variantId: "squat_low_bar" };
    return { patternId: "squat", variantId: "squat_high_bar" };
  }
  if (/(rdl|rumano|romanian)/.test(name)) {
    return { patternId: "hinge", variantId: "hinge_rdl" };
  }
  if (/(sumo|hexagonal|trap)/.test(name) && /(muerto|deadlift|barra)/.test(name)) {
    return { patternId: "hinge", variantId: "hinge_sumo_trap" };
  }
  if (/(peso muerto|deadlift|hip thrust|buenos dias|hiperextension)/.test(name)) {
    return { patternId: "hinge", variantId: "hinge_conventional" };
  }
  if (/(femoral|curl pierna|hamstring)/.test(name)) {
    return { patternId: "core_leg_iso", variantId: "leg_seated_curl" };
  }
  if (/(crunch|abdom|plancha|pallof|oblicuo)/.test(name)) {
    return { patternId: "core_leg_iso", variantId: "core_thoracic_crunch" };
  }
  if (/(elevacion lateral|elevaciones laterales|lateral raise|vuelos)/.test(name)) {
    return { patternId: "shoulders_iso", variantId: "shoulder_lat_cable_30" };
  }
  if (/(face pull|pajaro|deltoides posterior|peck deck inv)/.test(name)) {
    return { patternId: "shoulders_iso", variantId: "shoulder_rear_facepull" };
  }
  if (/(tricep|katana|copa|frances|rompecraneos)/.test(name)) {
    if (/(polea|pushdown|v)/.test(name)) return { patternId: "triceps", variantId: "triceps_pushdown" };
    return { patternId: "triceps", variantId: "triceps_overhead_katana" };
  }
  if (/(curl|bicep)/.test(name)) {
    if (/(predicador|scott|martillo)/.test(name)) return { patternId: "curl", variantId: "curl_preacher_hammer" };
    return { patternId: "curl", variantId: "curl_bayesian" };
  }
  if (/(jalon|pulldown|dominad|pull.?up|chin.?up)/.test(name)) {
    if (/(supin|chin)/.test(name)) return { patternId: "vertical_pull", variantId: "vpull_supinated" };
    if (/(ancho|prono)/.test(name)) return { patternId: "vertical_pull", variantId: "vpull_wide_pronated" };
    return { patternId: "vertical_pull", variantId: "vpull_neutral_mag" };
  }
  if (/(remo|row)/.test(name)) {
    if (/(alto|t|pecho apoyado|abierto)/.test(name)) {
      return { patternId: "horizontal_pull", variantId: "hpull_elbows_flared" };
    }
    return { patternId: "horizontal_pull", variantId: "hpull_elbows_tucked" };
  }
  if (/(militar|hombro|overhead|arnold)/.test(name)) {
    if (/(pie|standing|barra)/.test(name)) return { patternId: "vertical_push", variantId: "vpush_standing_strict" };
    return { patternId: "vertical_push", variantId: "vpush_75_scapular" };
  }
  if (/(press|banca|pecho|fondos|lagartija)/.test(name)) {
    if (/(inclinad|30|45)/.test(name)) return { patternId: "horizontal_push", variantId: "push_bench_30" };
    if (/(cerrad|neutr|fondos)/.test(name)) return { patternId: "horizontal_push", variantId: "push_close_neutral" };
    return { patternId: "horizontal_push", variantId: "push_bench_flat_45" };
  }

  // 3. MovementPattern fallback (covers all 16 catalog patterns)
  if (pat === "squat" || pat === "lunge" || pat === "unilateral_leg") {
    return { patternId: "squat", variantId: pat === "squat" ? "squat_high_bar" : "squat_bulgarian_glute" };
  }
  if (pat === "hinge") return { patternId: "hinge", variantId: "hinge_rdl" };
  if (pat === "horizontal_push") return { patternId: "horizontal_push", variantId: "push_bench_flat_45" };
  if (pat === "vertical_push") return { patternId: "vertical_push", variantId: "vpush_75_scapular" };
  if (pat === "vertical_pull") return { patternId: "vertical_pull", variantId: "vpull_neutral_mag" };
  if (pat === "horizontal_pull") return { patternId: "horizontal_pull", variantId: "hpull_elbows_tucked" };
  if (pat === "curl") return { patternId: "curl", variantId: "curl_bayesian" };
  if (pat === "extension") return { patternId: "triceps", variantId: "triceps_overhead_katana" };
  if (pat === "lateral_raise" || pat === "abduction") {
    return { patternId: "shoulders_iso", variantId: "shoulder_lat_cable_30" };
  }
  if (pat === "flexion" || pat === "anti_extension" || pat === "anti_rotation" || pat === "rotation") {
    return { patternId: "core_leg_iso", variantId: "core_thoracic_crunch" };
  }

  // 4. Body-part fallback
  if (/(chest|pecho|pector)/.test(body)) return { patternId: "horizontal_push", variantId: "push_bench_30" };
  if (/(back|espalda|lat|dorsal)/.test(body)) return { patternId: "vertical_pull", variantId: "vpull_neutral_mag" };
  if (/(shoulder|hombro|deltoid)/.test(body)) return { patternId: "shoulders_iso", variantId: "shoulder_lat_cable_30" };
  if (/(tricep)/.test(body)) return { patternId: "triceps", variantId: "triceps_overhead_katana" };
  if (/(bicep|arm|brazo)/.test(body)) return { patternId: "curl", variantId: "curl_bayesian" };
  if (/(waist|abs|core|abdom)/.test(body)) return { patternId: "core_leg_iso", variantId: "core_thoracic_crunch" };
  return { patternId: "squat", variantId: "squat_high_bar" };
}

/** Accent-insensitive search across all biomechanical variants. */
export function searchBiomechanicsAtlas(query: string): BiomechanicalVariant[] {
  const q = normalizeSearch(query.trim());
  if (!q) return [...BIOMECHANICAL_VARIANTS];
  const tokens = q.split(/\s+/).filter(Boolean);
  return BIOMECHANICAL_VARIANTS.filter((variant) => {
    const haystack = normalizeSearch(
      [
        variant.label,
        variant.shortLabel,
        variant.subtitle,
        variant.biomechanicalFocus,
        ...variant.keywords,
        ...variant.muscleShifts.map((m) => m.muscle),
      ].join(" "),
    );
    return tokens.every((tok) => haystack.includes(tok));
  });
}
