import { useEffect, useState, useRef } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Item, Output, Task } from "./process.worker";
import { tools } from "./tools";
type Doc = PDFDocumentProxy | File;
type Page = Item & { doc: Doc };
async function draw(p: Page, c: HTMLCanvasElement, dpi = 0) {
  const ctx = c.getContext("2d")!;
  if (p.doc instanceof File) {
    const img = await createImageBitmap(p.doc);
    const scale = Math.min(
      1,
      (dpi ? 6000 : 180) / img.width,
      Math.sqrt(16000000 / (img.width * img.height)),
    );
    c.width = img.width * scale;
    c.height = img.height * scale;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    img.close();
  } else {
    const page = await p.doc.getPage(p.n);
    const rotation = page.rotate + p.r;
    const base = page.getViewport({ scale: 1, rotation });
    const viewport = page.getViewport({
      scale: dpi ? dpi / 72 : 165 / base.width,
      rotation,
    });
    if (
      viewport.width * viewport.height > 24000000 ||
      Math.max(viewport.width, viewport.height) > 16000
    )
      throw Error("Page too large. Lower the resolution.");
    c.width = Math.ceil(viewport.width);
    c.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    page.cleanup();
  }
}
function Preview({ page, view }: { page: Page; view: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const observer = new IntersectionObserver(([entry]) => {
      el.replaceChildren();
      if (entry.isIntersecting) {
        const canvas = document.createElement("canvas");
        el.append(canvas);
        draw(page, canvas, view ? 120 : 0).catch(() => {
          if (canvas.isConnected) el.textContent = "Preview unavailable";
        });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [page, view]);
  return <div style={{ minHeight: view ? 300 : 160 }} ref={ref} />;
}
function Download({ file }: { file: Output }) {
  const [url, U] = useState(""),
    [clicked, C] = useState(false);
  useEffect(() => {
    const u = URL.createObjectURL(file.blob);
    U(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <a href={url} download={file.name} onClick={() => C(true)}>
      {clicked ? "✓ Requested" : "↓ Download"} {file.name} (
      {Math.ceil(file.blob.size / 1024)} KB)
    </a>
  );
}
export default function Workspace({
  id,
  files,
  close,
}: {
  id: number;
  files: File[];
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    worker = useRef<Worker | null>(null);
  const [mode, M] = useState(id),
    [inputs, F] = useState(files),
    [pages, P] = useState<Page[]>([]),
    [progress, B] = useState<number | null>(0),
    [error, E] = useState(""),
    [results, R] = useState<Output[]>([]),
    [dpi, D] = useState(144),
    [quality, Q] = useState(85),
    [mark, T] = useState("CONFIDENTIAL"),
    [index, I] = useState(0);
  const view = mode === 12,
    image = mode === 1,
    busy = progress !== null;
  useEffect(() => {
    dialog.current!.showModal();
    return () => worker.current?.terminate();
  }, []);
  useEffect(() => {
    let active = true;
    const docs: PDFDocumentProxy[] = [];
    B(0);
    P([]);
    R([]);
    E("");
    I(0);
    (async () => {
      const list: Page[] = [];
      if (inputs.reduce((a, b) => a + b.size, 0) > 250000000)
        throw Error("Choose a batch under 250 MB.");
      for (const [f, file] of inputs.entries()) {
        let doc: Doc = file;
        if (image) {
          if (!file.type.startsWith("image/"))
            throw Error("Choose image files only.");
        } else {
          const pdf = await import("pdfjs-dist");
          pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
          const task = pdf.getDocument({
            data: await file.arrayBuffer(),
            isEvalSupported: false,
          });
          task.onPassword = () => {
            task.destroy();
            if (active) {
              B(null);
              E("Unlock the password-protected PDF first.");
            }
          };
          doc = await task.promise;
          if (!active) {
            doc.destroy();
            return;
          }
          docs.push(doc);
        }
        for (let n = 1; n <= (doc instanceof File ? 1 : doc.numPages); n++)
          list.push({ doc, n, f, r: 0 });
        if (active) B((f + 1) / inputs.length);
      }
      if (active) P(list);
    })()
      .catch((e) => {
        if (active) E("Cannot open files. " + e);
      })
      .finally(() => {
        if (active) B(null);
      });
    return () => {
      active = false;
      docs.forEach((d) => d.destroy());
    };
  }, [inputs, image]);
  function work(data: Task | Output[], offset = 0, scale = 1) {
    return new Promise<Output[]>((resolve, reject) => {
      const w = new Worker(new URL("./process.worker.ts", import.meta.url));
      worker.current = w;
      w.onerror = () => {
        w.terminate();
        reject(Error("Processing failed. Try a smaller batch."));
      };
      w.onmessage = ({ data }) => {
        if (data.count) {
          B(offset + (scale * data.count) / pages.length);
          return;
        }
        w.terminate();
        if (data.error) reject(Error(data.error));
        else resolve(data.done);
      };
      w.postMessage(data);
    });
  }
  async function run(zip = false) {
    B(0);
    E("");
    try {
      if (zip) {
        R([...results, ...(await work(results))]);
        return;
      }
      const items = pages.map(({ f, n, r }) => ({ f, n, r }));
      const task = { files: inputs, pages: items, id: mode, dpi, mark };
      if (![0, 1, 3, 4, 5, 11].includes(mode)) {
        R(await work(task));
        return;
      }
      const outputs: Output[] = [];
      let count = 0;
      const images: File[] = [];
      for (const f of new Set(pages.map((page) => page.f))) {
        const file = inputs[f];
        const name = f + 1 + "-" + file.name.replace(/\.pdf$/i, "");
        let text = "";
        for (const p of pages.filter((p) => p.f === f)) {
          if (mode === 11) {
            const page = await (p.doc as PDFDocumentProxy).getPage(p.n);
            text +=
              (await page.getTextContent()).items
                .map((t) => ("str" in t ? t.str + (t.hasEOL ? "\n" : " ") : ""))
                .join("") + "\n";
            page.cleanup();
          } else {
            const c = document.createElement("canvas");
            await draw(p, c, dpi);
            const ext = mode === 4 ? "png" : mode === 5 ? "webp" : "jpeg";
            const blob = await new Promise<Blob>((res, rej) =>
              c.toBlob(
                (b) =>
                  b && b.type === "image/" + ext
                    ? res(b)
                    : rej(Error("Unsupported image encoding")),
                "image/" + ext,
                quality / 100,
              ),
            );
            c.width = c.height = 0;
            if (image || mode === 3) images.push(new File([blob], "page.jpg"));
            else
              outputs.push({
                name: name + "-" + p.n + "." + (ext === "jpeg" ? "jpg" : ext),
                blob,
              });
          }
          B((++count / pages.length) * (image || mode === 3 ? 0.75 : 1));
        }
        if (mode === 11) {
          if (!text.trim())
            throw Error(
              "No embedded text in " + file.name + ". Scans require OCR.",
            );
          outputs.push({
            name: name + ".txt",
            blob: new Blob([text], { type: "text/plain" }),
          });
        }
        if (mode === 3 && images.length) {
          const [o] = await work(
            {
              ...task,
              files: images,
              pages: images.map((_, f) => ({ f, n: 1, r: 0 })),
            },
            (0.75 * count) / pages.length,
            0.25,
          );
          outputs.push(
            o.blob.size < file.size ||
              pages
                .filter((page) => page.f === f)
                .some(
                  (page, i) =>
                    page.n !== i + 1 ||
                    (!(page.doc instanceof File) &&
                      page.doc.numPages !== images.length),
                )
              ? { name: name + "-compressed.pdf", blob: o.blob }
              : { name: name + "-original.pdf", blob: file },
          );
          images.length = 0;
        }
      }
      R(
        image
          ? await work(
              {
                ...task,
                files: images,
                pages: images.map((_, f) => ({ f, n: 1, r: 0 })),
              },
              0.75,
              0.25,
            )
          : outputs,
      );
    } catch (e) {
      E(String(e));
    } finally {
      B(null);
    }
  }
  function move(i: number, j: number) {
    if (i < 0 || j < 0 || i >= pages.length || j >= pages.length) return;
    const a = pages.slice();
    a.splice(j, 0, ...a.splice(i, 1));
    P(a);
  }
  return (
    <dialog ref={dialog} aria-label="PDF workspace" onCancel={close}>
      <div className="row">
        <select
          aria-label="Tool"
          disabled={busy}
          value={mode}
          onChange={(e) => {
            const m = +e.target.value;
            if ((m === 1) !== image) F([]);
            M(m);
            R([]);
            I(0);
          }}
        >
          {tools.map(([title], i) => (
            <option key={i} value={i}>
              {title}
            </option>
          ))}
        </select>
        <button onClick={close}>Close</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && (
        <progress
          aria-label="Processing"
          value={progress || undefined}
          max={1}
        />
      )}
      {results.length ? (
        <>
          <h2>Ready to download</h2>
          <div className="bar">
            {results.map((o) => (
              <Download key={o.name} file={o} />
            ))}
          </div>
          {!busy && (
            <div className="bar">
              {!results.at(-1)?.name.endsWith(".zip") && (
                <button className="primary" onClick={() => run(true)}>
                  Create ZIP
                </button>
              )}
              <button onClick={() => R([])}>Back</button>
            </div>
          )}
        </>
      ) : (
        <>
          <fieldset disabled={busy}>
            <div className="bar">
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!busy)
                    F([...inputs, ...Array.from(e.dataTransfer.files)]);
                }}
              >
                Add or drop {image ? "images" : "PDFs"}{" "}
                <input
                  type="file"
                  multiple
                  accept={image ? "image/*" : "application/pdf"}
                  onChange={(e) => {
                    F([...inputs, ...Array.from(e.target.files || [])]);
                    e.target.value = "";
                  }}
                />
              </label>
              {!!inputs.length && <button onClick={() => F([])}>Clear</button>}
            </div>
            {!!pages.length && (
              <>
                {view ? (
                  <div className="bar">
                    <button disabled={!index} onClick={() => I(index - 1)}>
                      Previous
                    </button>
                    {index + 1} / {pages.length}
                    <button
                      disabled={index === pages.length - 1}
                      onClick={() => I(index + 1)}
                    >
                      Next
                    </button>
                  </div>
                ) : (
                  <p>Drag to reorder. Remove pages you don’t need.</p>
                )}
                <div className="pages">
                  {(view ? [pages[index]] : pages).map(
                    (p, i) =>
                      p && (
                        <article
                          key={p.f + "-" + p.n}
                          draggable={!view}
                          onDragStart={(e) =>
                            e.dataTransfer.setData("text/plain", String(i))
                          }
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (!busy && !view)
                              move(+e.dataTransfer.getData("text/plain"), i);
                          }}
                        >
                          <Preview page={p} view={view} />
                          {inputs[p.f].name} · {p.n}
                          {!view && (
                            <div>
                              <button
                                aria-label="Move earlier"
                                disabled={!i}
                                onClick={() => move(i, i - 1)}
                              >
                                ←
                              </button>
                              <button
                                aria-label="Move later"
                                disabled={i === pages.length - 1}
                                onClick={() => move(i, i + 1)}
                              >
                                →
                              </button>
                              {mode === 7 && (
                                <button
                                  aria-label="Rotate"
                                  onClick={() =>
                                    P(
                                      pages.map((a) =>
                                        a === p ? { ...a, r: a.r + 90 } : a,
                                      ),
                                    )
                                  }
                                >
                                  ↻
                                </button>
                              )}
                              <button
                                aria-label="Remove"
                                onClick={() => P(pages.filter((a) => a !== p))}
                              >
                                ×
                              </button>
                            </div>
                          )}
                        </article>
                      ),
                  )}
                </div>
                {mode === 3 && (
                  <p>
                    JPEG compression flattens text, forms and links. Smaller
                    originals are kept.
                  </p>
                )}
                <div className="bar">
                  {[0, 1, 3, 4, 5].includes(mode) && (
                    <>
                      <label>
                        Resolution{" "}
                        <select
                          value={dpi}
                          onChange={(e) => D(+e.target.value)}
                        >
                          {[72, 96, 144, 200, 300].map((n) => (
                            <option key={n} value={n}>
                              {n} DPI
                            </option>
                          ))}
                        </select>
                      </label>
                      {mode !== 4 && (
                        <label>
                          Quality {quality}%{" "}
                          <input
                            type="range"
                            min={10}
                            value={quality}
                            onChange={(e) => Q(+e.target.value)}
                          />
                        </label>
                      )}
                    </>
                  )}
                  {mode === 10 && (
                    <label>
                      Watermark{" "}
                      <input value={mark} onChange={(e) => T(e.target.value)} />
                    </label>
                  )}
                  {!view && (
                    <button
                      className="primary"
                      disabled={mode === 10 && !mark.trim()}
                      onClick={() => run()}
                    >
                      {tools[mode][0]} →
                    </button>
                  )}
                </div>
              </>
            )}
          </fieldset>
        </>
      )}
    </dialog>
  );
}
