#!/usr/bin/env node
/**
 * Read-only baseline audit. Does NOT mutate original photos or Sanity.
 * Usage: node --experimental-strip-types scripts/cms-audit.mjs
 */
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { workSeries } from "../app/work-series-data.ts";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.resolve(projectRoot, "public");
const errors = [];
const duplicateFiles = [];
const duplicateIds = [];
const seenFiles = new Map();
const seenIds = new Map();

for (const series of workSeries) {
  if (!/^[a-z0-9-]+$/.test(series.slug)) errors.push("Unexpected slug: " + series.slug);
  const idSet = new Set();
  for (const work of series.works) {
    if (idSet.has(work.id)) duplicateIds.push(work.id);
    idSet.add(work.id);
    if (seenIds.has(work.id)) duplicateIds.push(work.id + " in " + series.slug);
    seenIds.set(work.id, series.slug);
    const imagePath = path.resolve(publicDir, "." + work.image);
    const galleryRoot = path.resolve(publicDir, "gallery");
    if (!imagePath.startsWith(galleryRoot + path.sep)) {
      errors.push("Image path is not within the gallery: " + work.id);
      continue;
    }
    try {
      const metadata = await stat(imagePath);
      if (!metadata.isFile() || !metadata.size) throw Error("Empty or not a file");
      const digest = createHash("sha256").update(await readFile(imagePath)).digest("hex");
      if (seenFiles.has(digest)) duplicateFiles.push([seenFiles.get(digest), work.id]);
      else seenFiles.set(digest, work.id);
    } catch {
      errors.push("Missing/unreadable original image: " + work.id + " at " + work.image);
    }
  }
}

if (duplicateIds.length) errors.push("Duplicate work IDs: " + duplicateIds.join(", "));
const count = workSeries.reduce((n, s) => n + s.works.length, 0);
console.log(JSON.stringify({
  project: "Masumi Shiohara static gallery baseline",
  series: workSeries.length,
  works: count,
  uniqueImageHashes: seenFiles.size,
  duplicates: duplicateFiles,
  missingOrInvalid: errors,
  readonly: true,
}, null, 2));
if (errors.length) process.exitCode = 1;
