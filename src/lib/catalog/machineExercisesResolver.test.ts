import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { equipmentMap } from "@/data/equipmentMap";
import exercisesCatalog from "@/data/exercisesCatalog.json";
import {
  getExercisesForMachine,
  MAX_EXERCISES_PER_MACHINE,
  MIN_EXERCISES_PER_MACHINE,
} from "./machineExercisesResolver";
import type { CatalogExercise } from "./types";

const FULL_CATALOG = exercisesCatalog as unknown as CatalogExercise[];

describe("machineExercisesResolver", () => {
  it("guarantees between 5 and 20 exercises for EVERY station in equipmentMap (curated-only and combined)", () => {
    const stationIds = Object.keys(equipmentMap);
    expect(stationIds.length).toBe(76);

    for (const id of stationIds) {
      const curatedOnly = getExercisesForMachine(id);
      expect(
        curatedOnly.length,
        `${id} (${equipmentMap[id].name}) curatedOnly=${curatedOnly.length}`,
      ).toBeGreaterThanOrEqual(MIN_EXERCISES_PER_MACHINE);
      expect(
        curatedOnly.length,
        `${id} (${equipmentMap[id].name}) curatedOnly=${curatedOnly.length}`,
      ).toBeLessThanOrEqual(MAX_EXERCISES_PER_MACHINE);

      const combined = getExercisesForMachine(id, FULL_CATALOG);
      expect(
        combined.length,
        `${id} (${equipmentMap[id].name}) combined=${combined.length}`,
      ).toBeGreaterThanOrEqual(MIN_EXERCISES_PER_MACHINE);
      expect(
        combined.length,
        `${id} (${equipmentMap[id].name}) combined=${combined.length}`,
      ).toBeLessThanOrEqual(MAX_EXERCISES_PER_MACHINE);
    }
  });

  it("strictly caps versatile multi-exercise stations at 20 diverse exercises", () => {
    const heavyStations = [
      "CG-EQP-0017",
      "CG-EQP-0022",
      "CG-EQP-0035",
      "CG-EQP-0036",
      "CG-EQP-0039",
      "CG-EQP-0045",
      "CG-EQP-0050",
    ];
    for (const id of heavyStations) {
      const list = getExercisesForMachine(id, FULL_CATALOG);
      expect(list.length, id).toBe(MAX_EXERCISES_PER_MACHINE);
      const uniqueIds = new Set(list.map((e) => e.id));
      expect(uniqueIds.size, id).toBe(MAX_EXERCISES_PER_MACHINE);
    }
  });

  it("ensures every documented station (all 75 active photos) exists on disk", () => {
    const root = process.cwd();
    const documented = Object.values(equipmentMap).filter(
      (entry) => entry.id !== "CG-EQP-0058",
    );
    expect(documented.length).toBe(75);
    for (const entry of documented) {
      expect(entry.views.length, entry.id).toBeGreaterThan(0);
      for (const view of entry.views) {
        const diskPath = path.join(root, view.src);
        expect(fs.existsSync(diskPath), `Missing image ${view.src}`).toBe(true);
      }
    }
  });
});
