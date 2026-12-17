// Keep the original file on the device. Only send the square rendered preview.
export async function avatarPhoto(file: File) {
  if (!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size > 10_000_000) throw Error();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    canvas.width = canvas.height = 192;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#100d22';
    context.fillRect(0, 0, 192, 192);
    context.imageSmoothingQuality = 'high';
    const side = Math.min(bitmap.width, bitmap.height);
    context.drawImage(bitmap, (bitmap.width-side)/2, (bitmap.height-side)/2, side, side, 0, 0, 192, 192);
  } finally { bitmap.close(); }
  for (const format of ['image/webp','image/jpeg']) {
    for (const quality of [.9, .8, .68, .5]) {
      const encoded = canvas.toDataURL(format, quality);
      const prefix = 'data:' + format + ';base64,';
      if (!encoded.startsWith(prefix)) break;
      if (atob(encoded.slice(prefix.length)).length <= 32768) return encoded;
    }
  }
  throw Error();
}
