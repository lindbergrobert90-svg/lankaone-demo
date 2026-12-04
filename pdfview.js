// Shows PDFs inside the app on every device, including phones whose browsers
// cannot display an embedded PDF. Uses PDF.js, served from LankaOne itself.
//
// Pages are drawn as images, so links inside a PDF cannot be clicked. That is
// deliberate: a forged document cannot lead anyone to a phishing site. The
// page text is also placed in hidden text for screen readers.
import { getDocument, GlobalWorkerOptions } from "./vendor/pdfjs/pdf.min.js";

GlobalWorkerOptions.workerSrc = new URL("./vendor/pdfjs/pdf.worker.min.js", import.meta.url).href;

async function render(bytes, container) {
  const task = getDocument({
    data: bytes,
    isEvalSupported: false, // no generated code, so the security policy can forbid it
    enableXfa: false,
    standardFontDataUrl: new URL("./vendor/pdfjs/standard_fonts/", import.meta.url).href,
  });
  const pdf = await task.promise;
  container.replaceChildren();
  const width = Math.max(280, container.clientWidth || 800);
  const ratio = Math.min(window.devicePixelRatio || 1, 2.5);
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: (width / base.width) * ratio });
    const canvas = document.createElement("canvas");
    canvas.className = "pdf-page";
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `Page ${n} of ${pdf.numPages}`);
    container.append(canvas);
    await page.render({ canvas, viewport }).promise;
    const text = await page.getTextContent();
    const sr = document.createElement("div");
    sr.className = "sr";
    sr.textContent = text.items.map((i) => i.str).join(" ");
    container.append(sr);
  }
  await task.destroy();
  return pdf.numPages;
}

window.LankaOnePDF = { render };
window.dispatchEvent(new Event("lankaone-pdf-ready"));
