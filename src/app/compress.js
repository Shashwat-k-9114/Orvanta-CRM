// Shrinks photos in the browser before upload. Other files, and anything that would not get smaller, pass through.
const LIMITS = { document: { side: 2400, quality: 0.85, type: 'image/jpeg' }, media: { side: 2000, quality: 0.82, type: 'image/webp' } };

export async function compressImage(file, purpose) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  const { side, quality, type } = LIMITS[purpose];
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const ctx = canvas.getContext('2d');
    if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
    // Browsers that cannot encode the type silently return PNG.
    if (!blob || blob.type !== type || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${type === 'image/jpeg' ? 'jpg' : 'webp'}`, { type });
  } catch {
    return file;
  }
}
