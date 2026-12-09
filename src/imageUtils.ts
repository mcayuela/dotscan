export interface PreparedImage {
  blob: Blob;
  url: string;
  width: number;
  height: number;
}

const MAX_SIDE = 2400;

/**
 * Normalitza la foto abans de mostrar-la i enviar-la: aplica l'orientació EXIF, la redueix
 * si és enorme i la desa com a JPEG. La imatge mostrada i la processada són exactament
 * la mateixa, de manera que els percentatges de les caixes encaixen sempre.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("No s'ha pogut llegir la imatge. Prova amb un JPG o PNG.");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No s'ha pogut preparar la imatge."))), "image/jpeg", 0.92),
  );
  return { blob, url: URL.createObjectURL(blob), width, height };
}

/** Data URL JPEG reduïda (per desar a l'historial sense omplir el localStorage). */
export async function toDataUrl(blob: Blob, maxSide: number, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}
