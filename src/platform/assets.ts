/** HTML末尾に埋め込んだBase64の素材を、必要になったときだけ展開する。 */
export function assetBytes(name: string): Uint8Array | null {
  const text = document.querySelector(`script[data-asset="${name}"]`)?.textContent;
  if (!text) return null;
  const bin = atob(text.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** 手書きの書体を使えるようにする。読めなければ端末の書体のまま続ける */
export async function loadFonts(): Promise<void> {
  await Promise.all([["Marker", "font-marker.woff2"], ["Pen", "font-pen.woff2"]].map(async ([family = "", file = ""]) => {
    const bytes = assetBytes(file);
    if (!bytes) return;
    try {
      document.fonts.add(await new FontFace(family, bytes as BufferSource).load());
    } catch {
      // 端末の書体でも遊べる
    }
  }));
}

export async function loadBitmap(name: string): Promise<ImageBitmap | null> {
  const bytes = assetBytes(name);
  return bytes && createImageBitmap(new Blob([bytes as BlobPart], { type: "image/webp" }));
}
