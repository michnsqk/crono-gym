#!/usr/bin/env node
/**
 * Splits src/data/exercisesCatalog.json (4.06 MB raw / 384 KB gzip) into:
 *   1. src/data/exercisesCatalogLite.json (~760 KB raw / ~58 KB gzip) — fast picker index
 *   2. src/data/exercisesInstructionsEs.json (~719 KB raw / ~87 KB gzip) — Spanish steps loaded on demand
 *
 * Keeps the original src/data/exercisesCatalog.json untouched for offline mapping scripts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const sourcePath = resolve(root, "src/data/exercisesCatalog.json");
const litePath = resolve(root, "src/data/exercisesCatalogLite.json");
const stepsPath = resolve(root, "src/data/exercisesInstructionsEs.json");

const catalog = JSON.parse(readFileSync(sourcePath, "utf8"));

const lite = [];
const instructionsEs = {};

for (const row of catalog) {
  const { instructions: _instr, instruction_steps, attribution: _attr, created_at: _created, ...rest } = row;
  lite.push(rest);
  const steps = instruction_steps?.es;
  if (Array.isArray(steps) && steps.length > 0) {
    instructionsEs[row.id] = steps;
  }
}

writeFileSync(litePath, JSON.stringify(lite));
writeFileSync(stepsPath, JSON.stringify(instructionsEs));

console.log(
  `Built exercisesCatalogLite.json (${lite.length} rows, ${Buffer.byteLength(JSON.stringify(lite))} bytes) and exercisesInstructionsEs.json (${Object.keys(instructionsEs).length} entries, ${Buffer.byteLength(JSON.stringify(instructionsEs))} bytes).`,
);
