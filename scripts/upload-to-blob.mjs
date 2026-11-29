// Copies every picture already uploaded on this machine (storage/uploads/images/**, or UPLOAD_DIR) into Vercel Blob,
// at the same images/<folder>/<file>.webp pathname src/lib/uploads.ts uses, so the paths in the database keep working
// once the site runs with BLOB_READ_WRITE_TOKEN. Files already in the store are skipped. Run once per machine that
// has uploads:
//
//   node --env-file=.env.local scripts/upload-to-blob.mjs
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { head, put } from "@vercel/blob";

if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("ใส่ BLOB_READ_WRITE_TOKEN ใน .env.local ก่อน (Vercel → Storage → Blob store → .env.local)");
  process.exit(1);
}

const root = path.resolve(process.env.UPLOAD_DIR?.trim() || path.join(process.cwd(), "storage", "uploads"));
const images = path.join(root, "images");
let copied = 0;
let skipped = 0;

let folders = [];
try {
  folders = await readdir(images);
} catch {
  console.log(`ไม่มีรูปในเครื่องนี้ (${images})`);
  process.exit(0);
}

for (const folder of folders) {
  const files = await readdir(path.join(images, folder)).catch(() => []);
  for (const file of files) {
    if (!/^[a-f0-9]+_\d+\.webp$/.test(file)) continue;
    const pathname = `images/${folder}/${file}`;
    if (await head(pathname).catch(() => null)) {
      skipped++;
      continue;
    }
    const body = await readFile(path.join(images, folder, file));
    await put(pathname, body, { access: "private", contentType: "image/webp", addRandomSuffix: false });
    copied++;
    console.log(`✓ ${pathname}`);
  }
}
console.log(`เสร็จ: อัปโหลด ${copied} รูป, มีอยู่แล้ว ${skipped} รูป`);
