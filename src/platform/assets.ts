/** HTML末尾に埋め込んだBase64の素材を、必要になったときだけ展開する。 */
export function assetBytes(name: string): Uint8Array | null {
  const text = document.querySelector(`script[data-asset="${name}"]`)?.textContent;
  if (!text) return null;
  const bin = atob(text.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function loadBitmap(name: string): Promise<ImageBitmap | null> {
  const bytes = assetBytes(name);
  return bytes && createImageBitmap(new Blob([bytes as BlobPart], { type: "image/webp" }));
}
