export function reportFile(text, date) {
  return new File([text], `mainichi-anki-report-${date}.txt`, { type: 'text/plain' });
}
export function canShareFile(file, nav = navigator) {
  try { return typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] }); } catch { return false; }
}
export async function shareFile(file, nav = navigator) { return nav.share({ files: [file] }); }
export function saveFile(file) {
  const url = URL.createObjectURL(file), link = document.createElement('a');
  link.href = url; link.download = file.name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
