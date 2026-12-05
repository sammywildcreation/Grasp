/**
 * How many pages a PDF has, counted in the browser before anything uploads (5 Dec 2026). pdf.js is already here for the reader. The file is read through an object URL, so
 * pdf.js fetches only what it needs (the page tree), not the whole file into memory. Returns null when it cannot tell (a file pdf.js cannot open): the caller lets the upload go on
 * and extraction says what is wrong, because refusing a file on a count we do not have would be a guess.
 */
export async function countPdfPages(file: Blob): Promise<number | null> {
  const url = URL.createObjectURL(file);
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const task = pdfjs.getDocument({ url });
    try {
      const doc = await task.promise;
      const n = doc.numPages;
      return n;
    } finally {
      void task.destroy();
    }
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
