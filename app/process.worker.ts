import { PDFDocument, degrees, rgb } from "pdf-lib";
export type Item = { f: number; n: number; r: number };
export type Task = {
  files: File[];
  pages: Item[];
  id: number;
  mark: string;
  dpi: number;
};
export type Output = { name: string; blob: Blob };
self.onmessage = async ({ data }: { data: Task | Output[] }) => {
  try {
    if (Array.isArray(data)) {
      const { zipSync } = await import("fflate");
      const entries: Record<string, Uint8Array> = {};
      for (const o of data)
        entries[o.name] = new Uint8Array(await o.blob.arrayBuffer());
      postMessage({
        done: [
          {
            name: "FolioWisp.zip",
            blob: new Blob([zipSync(entries, { level: 0 }).slice().buffer]),
          },
        ],
      });
      return;
    }
    const { files, pages, id, mark, dpi } = data;
    const done: Output[] = [];
    const combined = id === 3 || id === 2 || id === 1;
    let count = 0;
    for (const [f, file] of files.entries()) {
      const list = combined ? pages : pages.filter((p) => p.f === f);
      if (!list.length) continue;
      let out = await PDFDocument.create();
      const sources = new Map<number, PDFDocument>();
      async function save(suffix = "") {
        let blob = new Blob([(await out.save()).slice().buffer], {
          type: "application/pdf",
        });
        let name = combined
          ? "Combined"
          : f + 1 + "-" + file.name.replace(/\.pdf$/i, "") + suffix;

        done.push({ name: name + ".pdf", blob });
      }
      for (const { f: index, n, r } of list) {
        if (id === 1 || id === 3) {
          const img = await out.embedJpg(await files[index].arrayBuffer());
          const w = (img.width * 72) / dpi,
            h = (img.height * 72) / dpi;
          out.addPage([w, h]).drawImage(img, { width: w, height: h });
        } else {
          if (!sources.has(index))
            sources.set(
              index,
              await PDFDocument.load(await files[index].arrayBuffer()),
            );
          const [page] = await out.copyPages(sources.get(index)!, [n - 1]);
          out.addPage(page);
          page.setRotation(degrees((page.getRotation().angle + r) % 360));
          if (id === 10) {
            const { width, height } = page.getSize();
            page.drawText(mark, {
              x: width * 0.18,
              y: height * 0.35,
              size: Math.min(64, (width * 0.7) / mark.length),
              rotate: degrees(30),
              opacity: 0.32,
              color: rgb(0.18, 0.25, 0.45),
            });
          }
          if (id === 6) {
            await save("-page-" + n);
            out = await PDFDocument.create();
          }
        }
        postMessage({ count: ++count });
      }
      if (id !== 6) await save();
      if (combined) break;
    }
    postMessage({ done });
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
