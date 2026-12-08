export async function downloadReceiptImage(element: HTMLElement, filename: string) {
  const { toBlob } = await import("html-to-image");
  const blob = await toBlob(element, {
    pixelRatio: 2,
    skipFonts: true,
    filter: (node) => !(node instanceof HTMLElement && node.dataset["receiptExclude"] === "true"),
  });
  if (!blob) throw new Error("Picha ya risiti haipatikani.");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
