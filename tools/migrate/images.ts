import { existsSync } from 'node:fs';
import path from 'node:path';

import sharp from 'sharp';

import type { AnyRow } from '@/data/schema';

/** Same size and quality as a picture added from the program (src/core/pickImage.ts). */
const SIDE = 480;

/** Product pictures are files next to the old database; the new one keeps them inside the product. */
export async function embedImages(products: AnyRow[], folder: string) {
  let moved = 0;
  const missing: string[] = [];
  for (const p of products) {
    if (!p.imagePath) continue;
    // Saved as a full Windows path, so only the file name is of use here.
    const name = path.win32.basename(p.imagePath as string);
    const file = [path.join(folder, 'images', 'products', name), path.join(folder, 'images', name)].find((f) => existsSync(f));
    try {
      if (!file) throw new Error('not found');
      const jpeg = await sharp(file).rotate().resize(SIDE, SIDE, { fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 70 }).toBuffer();
      p.imagePath = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
      moved += 1;
    } catch (e) {
      missing.push(`${String(p.name)}: ${name} (${(e as Error).message})`);
      p.imagePath = null;
    }
  }
  return { moved, missing };
}
