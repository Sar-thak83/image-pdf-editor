import {
  Document,
  Paragraph,
  TextRun,
  FrameAnchorType,
  FrameWrap,
  Packer,
  HeadingLevel,
  AlignmentType,
} from "docx";
import {
  getDocument,
  GlobalWorkerOptions,
  Util,
  type PDFPageProxy,
} from "pdfjs-dist";

type Fragment = {
  x: number;
  y: number;
  width: number;
  size: number;
  text: string;
  bold: boolean;
  italic: boolean;
};

async function extract(page: PDFPageProxy) {
  const view = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const fragments: Fragment[] = [];
  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [, , a, b, x, y] = Util.transform(view.transform, item.transform);
    const font = page.commonObjs.has(item.fontName)
      ? page.commonObjs.get(item.fontName)?.name || ""
      : "";
    fragments.push({
      x,
      y,
      width: item.width,
      size: Math.hypot(a, b) || 11,
      text: item.str.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ""),
      bold: /bold|black|heavy/i.test(font),
      italic: /italic|oblique/i.test(font),
    });
  }
  return fragments;
}

function paragraphs(
  fragments: Fragment[],
  view: { width: number },
  layout: boolean,
  scale: number,
) {
  const rows: Fragment[][] = [];
  for (const f of fragments.sort((a, b) => a.y - b.y)) {
    const last = rows.at(-1);
    if (last && Math.abs(last[0].y - f.y) < Math.min(4, f.size * 0.3))
      last.push(f);
    else rows.push([f]);
  }
  const sizes = fragments.map((f) => f.size).sort((a, b) => a - b);
  const body = sizes[Math.floor((sizes.length - 1) / 2)] || 11;
  // Keep separated columns in independent Word frames.
  const lines = layout
    ? rows.flatMap((row) => {
        const groups: Fragment[][] = [];
        for (const f of row.sort((a, b) => a.x - b.x)) {
          const group = groups.at(-1),
            prev = group?.at(-1);
          if (
            group &&
            prev &&
            f.x - prev.x - prev.width < Math.max(10, f.size * 1.5)
          )
            group.push(f);
          else groups.push([f]);
        }
        return groups;
      })
    : rows;
  return lines.map((row, i) => {
    row.sort((a, b) => a.x - b.x);
    const first = row[0],
      end = row[row.length - 1];
    const centered =
      Math.abs(first.x + end.x + end.width - view.width) < 14 &&
      first.x > view.width * 0.12;
    const heading = first.size >= Math.max(15, body * 1.22);
    const gap = !layout && i ? first.y - rows[i - 1][0].y - first.size : 0;
    return new Paragraph({
      frame: layout
        ? {
            type: "absolute",
            anchor: {
              horizontal: FrameAnchorType.PAGE,
              vertical: FrameAnchorType.PAGE,
            },
            wrap: FrameWrap.NONE,
            position: {
              x: Math.round(Math.max(0, first.x) * 20 * scale),
              y: Math.round(Math.max(0, first.y - first.size) * 20 * scale),
            },
            width: Math.round(
              Math.max(
                12,
                Math.min(
                  view.width - first.x,
                  (end.x + end.width - first.x) * 1.08 + 6,
                ),
              ) *
                20 *
                scale,
            ),
          }
        : undefined,
      heading: heading ? HeadingLevel.HEADING_1 : undefined,
      alignment:
        !layout && centered ? AlignmentType.CENTER : AlignmentType.LEFT,
      indent: {
        left:
          layout || centered
            ? 0
            : Math.round(
                Math.max(0, Math.min(first.x - 30, view.width * 0.6)) * 20,
              ),
      },
      spacing: {
        before: Math.round(Math.max(0, Math.min(gap, 60)) * 20),
        after: 0,
      },
      children: row.map((f, j) => {
        const prev = row[j - 1];
        const space = prev ? f.x - prev.x - prev.width : 0;
        const prefix =
          space > f.size * 2
            ? "\t"
            : space > f.size * 0.14 &&
                !/\s$/.test(prev.text) &&
                !/^\s/.test(f.text)
              ? " "
              : "";
        return new TextRun({
          text: prefix + f.text,
          bold: heading || f.bold,
          italics: f.italic,
          size: Math.round(Math.min(96, Math.max(4, f.size * scale)) * 2),
          color: "151515",
          font: "Arial",
        });
      }),
    });
  });
}
import type { Worker as OCRWorker } from "tesseract.js";
async function recognize(page: PDFPageProxy, worker: OCRWorker) {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(3, 3200 / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  try {
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport })
      .promise;
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    const fragments: Fragment[] = [];
    for (const block of data.blocks ?? [])
      for (const para of block.paragraphs)
        for (const line of para.lines) {
          const size = ((line.bbox.y1 - line.bbox.y0) / scale) * 1.12;
          for (const { bbox, text } of line.words) {
            if (!text.trim()) continue;
            fragments.push({
              x: bbox.x0 / scale,
              y: line.bbox.y1 / scale,
              width: (bbox.x1 - bbox.x0) / scale,
              size,
              text,
              bold: false,
              italic: false,
            });
          }
        }
    return fragments;
  } finally {
    canvas.width = canvas.height = 0;
  }
}
export async function convert(
  file: File,
  layout: boolean,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  signal.throwIfAborted();
  const task = getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  });
  let worker: OCRWorker | undefined;
  const cancel = () => {
    void task.destroy();
    void worker?.terminate();
  };
  signal.addEventListener("abort", cancel);
  try {
    const pdf = await task.promise;
    const sections = [];
    let scans = 0,
      empty = 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      signal.throwIfAborted();
      progress("Reading page " + n + " of " + pdf.numPages);
      const page = await pdf.getPage(n);
      try {
        const view = page.getViewport({ scale: 1 });
        const scale = Math.min(1, 1500 / Math.max(view.width, view.height));
        const w = Math.max(96, view.width * scale),
          h = Math.max(96, view.height * scale);
        let fragments = await extract(page);
        if (!fragments.length) {
          progress(
            "Recognizing English text on page " + n + " of " + pdf.numPages,
          );
          if (!worker) {
            const { createWorker } = await import("tesseract.js");
            const root = location.origin + "/ocr";
            worker = await createWorker("eng", 1, {
              workerPath: root + "/worker.min.js",
              corePath: root,
              langPath: root,
              workerBlobURL: false,
              errorHandler: () => {},
            });
          }
          signal.throwIfAborted();
          fragments = await recognize(page, worker);
          if (fragments.length) scans++;
          else empty++;
        }
        const children = paragraphs(fragments, view, layout, scale);
        if (layout || !children.length)
          children.push(
            new Paragraph({ text: "", spacing: { before: 0, after: 0 } }),
          );
        const margin = layout ? 0 : 600;
        sections.push({
          properties: {
            page: {
              size: { width: Math.round(w * 20), height: Math.round(h * 20) },
              margin: {
                top: margin,
                bottom: margin,
                left: margin,
                right: margin,
                header: 0,
                footer: 0,
              },
            },
          },
          children,
        });
      } finally {
        page.cleanup();
      }
    }
    if (empty === pdf.numPages) throw new Error("No readable text");
    progress("Creating Word document…");
    const blob = await Packer.toBlob(
      new Document({ sections, creator: "FolioWisp", title: file.name }),
    );
    return { blob, scans, empty, total: pdf.numPages };
  } finally {
    signal.removeEventListener("abort", cancel);
    await worker?.terminate();
    await task.destroy();
  }
}
