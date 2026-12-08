import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import sharp from "sharp";

const root = path.resolve("public/images/products");
const sourceRoot = "public/images/products";
const folders = ["amber", "aquatic", "floral-woody"];
const views = ["front.webp", "side.webp", "angle-45.webp", "back.webp"];
const captionedAssets = new Set([
  "aquatic/side.webp",
  "aquatic/back.webp",
  "floral-woody/front.webp",
]);
const results = [];

for (const folder of folders) {
  for (const filename of views) {
    const relative = `${folder}/${filename}`;
    const filePath = path.join(root, folder, filename);
    const sourcePath = `${sourceRoot}/${relative}`;
    const original = spawnSync("git", ["show", `origin/main:${sourcePath}`], {
      encoding: null,
      maxBuffer: 25 * 1024 * 1024,
    });

    if (original.status !== 0 || !original.stdout?.length) {
      throw new Error(`Could not read original source asset from main: ${sourcePath}`);
    }

    const sourceBuffer = original.stdout;
    const metadata = await sharp(sourceBuffer).metadata();

    if (!metadata.width || !metadata.height) {
      throw new Error(`Could not read dimensions for ${relative}`);
    }

    const cropBottom = captionedAssets.has(relative) ? 60 : 0;
    let pipeline = sharp(sourceBuffer, { failOn: "error" });

    if (cropBottom > 0) {
      if (metadata.height - cropBottom < 300) {
        throw new Error(`Refusing unsafe crop for ${relative}`);
      }
      pipeline = pipeline.extract({
        left: 0,
        top: 0,
        width: metadata.width,
        height: metadata.height - cropBottom,
      });
    }

    const outputBuffer = await pipeline
      .webp({ quality: 92, effort: 6, smartSubsample: true })
      .toBuffer();

    const currentBuffer = await readFile(filePath);
    const changed = !currentBuffer.equals(outputBuffer);

    if (changed) {
      await writeFile(filePath, outputBuffer);
    }

    const converted = await sharp(outputBuffer).metadata();
    results.push({
      path: relative,
      sourceFormat: metadata.format,
      outputFormat: converted.format,
      width: converted.width,
      height: converted.height,
      croppedCaptionStripPx: cropBottom,
      changed,
      bytes: outputBuffer.length,
    });
  }
}

const rearView = results.find((result) => result.path === "floral-woody/back.webp");
console.log(JSON.stringify({
  converted: results.length,
  changed: results.filter((result) => result.changed).length,
  results,
  warning: rearView
    ? "floral-woody/back.webp is encoded as WebP but the original main-branch source remains a 363×321 screenshot containing a share overlay; it needs a clean replacement photo before launch."
    : null,
}, null, 2));
