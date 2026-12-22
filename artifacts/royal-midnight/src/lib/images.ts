const UPLOADED_PREFIX = "/api/storage/public-objects/";
const MAX_SIDE = 1400;

/** The widths vercel.json allows the resizer to produce. */
export type PhotoWidth = 640 | 1200;

/**
 * Address of a vehicle photo at the size the page needs. Photos uploaded from
 * the admin panel can weigh several megabytes, so they go through Vercel's
 * image resizer, which exists only on the deployed site.
 */
export function photoUrl(url: string, width: PhotoWidth, deployed: boolean = import.meta.env.PROD): string {
  if (!deployed || !url.startsWith(UPLOADED_PREFIX)) return url;
  return `/_vercel/image?url=${encodeURIComponent(url)}&w=${width}&q=75`;
}

/** Size that fits in a square of `max`, keeping the shape and never enlarging. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Shrink a photo to WebP before it is uploaded. Returns the original when the
 * browser cannot do it or the result is not smaller. GIFs are left alone so
 * they keep their animation.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_SIDE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.8));
    // Safari cannot write WebP and hands back a PNG, which can be larger.
    if (!blob || blob.size >= file.size) return file;
    const extension = blob.type === "image/webp" ? "webp" : "png";
    return new File([blob], file.name.replace(/\.[^.]*$/, "") + "." + extension, { type: blob.type });
  } catch {
    return file;
  }
}
