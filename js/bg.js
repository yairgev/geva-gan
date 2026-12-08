// Shared AI background removal (runs in the browser, model is downloaded once and cached)
const IMGLY = 'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm';
let mod = null;

export async function removeBg(blob, { model = 'isnet_fp16', progress } = {}) {
  if (!mod) mod = await import(IMGLY);
  return mod.removeBackground(blob, { model, output: { format: 'image/png', quality: 1 }, progress });
}
