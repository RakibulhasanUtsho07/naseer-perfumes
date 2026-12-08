import path from "node:path";
import { readdir, rename } from "node:fs/promises";
import sharp from "sharp";

const root = path.resolve("public/images/products");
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
    const metadata = await sharp(filePath).metadata();

    if (!metadata.width || !metadata.height) {
      throw new Error(`Could not read dimensions for ${relative}`);
    }

    const cropBottom = captionedAssets.has(relative) ? 60 : 0;
    const outputPath = `${filePath}.normalized.tmp`;
    let pipeline = sharp(filePath, { failOn: "error" });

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

    await pipeline
      .webp({ quality: 92, effort: 6, smartSubsample: true })
      .toFile(outputPath);

    await rename(outputPath, filePath);

    const converted = await sharp(filePath).metadata();
    results.push({
      path: relative,
      sourceFormat: metadata.format,
      outputFormat: converted.format,
      width: converted.width,
      height: converted.height,
      croppedCaptionStripPx: cropBottom,
      bytes: (await sharp(filePath).toBuffer()).length,
    });
  }
}

const rearView = results.find((result) => result.path === "floral-woody/back.webp");
console.log(JSON.stringify({
  converted: results.length,
  results,
  warning: rearView
    ? "floral-woody/back.webp is now a real WebP file, but its source remains a 363×321 screenshot containing a share overlay; it needs a clean replacement photo before launch."
    : null,
}, null, 2));
