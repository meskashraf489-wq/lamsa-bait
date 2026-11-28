import { api } from "./api";
import { ApiError } from "./api-error";

const MAX_UPLOAD_BYTES = 360 * 1024;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new ApiError("invalid_upload", 0);
  if (file.size > MAX_SOURCE_BYTES) throw new ApiError("invalid_upload", 0);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ApiError("invalid_upload", 0);
  }

  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new ApiError("invalid_upload", 0);
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let quality = 0.84;
  let blob = await toJpeg(canvas, quality);
  while (blob.size > MAX_UPLOAD_BYTES && quality > 0.24) {
    quality -= 0.12;
    blob = await toJpeg(canvas, quality);
  }
  if (blob.size > MAX_UPLOAD_BYTES) throw new ApiError("invalid_upload", 0);
  return blob;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ApiError("invalid_upload", 0))),
      "image/jpeg",
      quality,
    );
  });
}

export async function uploadProductImage(file: File): Promise<string> {
  const blob = await compressImage(file);
  try {
    const result = await api.uploadProductImage(blob);
    return result.imagePath;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("upload_failed", 0);
  }
}
