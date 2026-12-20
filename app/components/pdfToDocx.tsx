"use client";
import { useState, useEffect, useRef } from "react";
import FileUpload from "./FileUpload";
import { FileText, X } from "lucide-react";
type Job = {
  id: number;
  file: File;
  status: string;
  blob?: Blob;
  error?: boolean;
};
function Save({ blob, name }: { blob: Blob; name: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const link = URL.createObjectURL(blob);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [blob]);
  return (
    <a className="text-blue-700 font-semibold" download={name} href={url}>
      Download {name.endsWith(".zip") ? "ZIP" : "DOCX"}
    </a>
  );
}
const filename = (file: File) => file.name.replace(/\.pdf$/i, "") + ".docx";
export default function PDFToDocxConverter() {
  const [jobs, setJobs] = useState<Job[]>([]),
    [layout, setLayout] = useState(false),
    [busy, setBusy] = useState(false),
    [zip, setZip] = useState<Blob>(),
    [error, setError] = useState("");
  const counter = useRef(0),
    controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function update(id: number, values: Partial<Job>) {
    setJobs((list) => list.map((j) => (j.id === id ? { ...j, ...values } : j)));
  }
  async function run(queue: Job[]) {
    setBusy(true);
    setZip(undefined);
    setError("");
    const abort = new AbortController();
    controller.current = abort;
    try {
      for (const { id, file } of queue) {
        if (abort.signal.aborted) break;
        update(id, { status: "Opening PDF…", error: false });
        try {
          const { convert } = await import("../utils/word");
          const { blob, total, scans, empty } = await convert(
            file,
            layout,
            abort.signal,
            (status) => update(id, { status }),
          );
          update(id, {
            blob,
            status:
              total +
              " page" +
              (total === 1 ? "" : "s") +
              " · " +
              "Editable text" +
              (scans ? " · OCR on " + scans + " (review spelling)" : "") +
              (empty
                ? " · " +
                  empty +
                  " pages left blank because no text was detected"
                : ""),
          });
        } catch (e) {
          const locked = e instanceof Error && e.name === "PasswordException";
          update(id, {
            error: true,
            status:
              e instanceof Error && e.message === "No readable text"
                ? "No readable text found. Try a clearer English scan."
                : locked
                  ? "Unlock this PDF before converting."
                  : "Conversion failed. Check the PDF or try a smaller file.",
          });
        }
      }
    } finally {
      setBusy(false);
    }
  }
  const pending = jobs.filter((j) => !j.blob);
  const ready = jobs.filter((j) => j.blob);
  async function pack() {
    setBusy(true);
    try {
      const { zipSync } = await import("fflate");
      const entries: Record<string, Uint8Array> = {};
      for (const j of ready)
        entries[j.id + "-" + filename(j.file).replace(/[\\/]/g, "_")] =
          new Uint8Array(await j.blob!.arrayBuffer());
      setZip(
        new Blob([zipSync(entries, { level: 0 }).slice().buffer], {
          type: "application/zip",
        }),
      );
    } catch {
      setError("Could not create ZIP. Download documents individually.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div>
        <h2>PDF to DOCX</h2>
        <p>
          Both modes create editable Word text. Pages without text use English
          OCR. Check scans for errors. Graphics and table borders may be
          omitted.
        </p>
      </div>
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        <div className="grid sm:grid-cols-2 gap-3">
          {["Editable text", "Preserve layout"].map((title, i) => (
            <button
              key={title}
              aria-pressed={layout === !!i}
              className="text-left rounded-2xl border border-slate-200 p-4 aria-pressed:border-blue-500 aria-pressed:bg-blue-50"
              onClick={() => {
                if (layout === !!i) return;
                setLayout(!!i);
                setZip(undefined);
                setError("");
                setJobs(
                  jobs.map(({ id, file }) => ({
                    id,
                    file,
                    status: "Ready to convert",
                  })),
                );
              }}
            >
              <b>{title}</b>
              <span className="block text-sm text-slate-600 mt-1">
                {i
                  ? "Keep text in editable Word frames near its original position."
                  : "Rebuild headings and text in normal Word paragraphs."}
              </span>
            </button>
          ))}
        </div>
        {jobs.length > 0 && (
          <div className="divide-y divide-slate-200">
            {jobs.map((j) => (
              <div
                key={j.id}
                className="flex gap-3 items-center flex-wrap py-4 text-sm"
              >
                <FileText className="text-blue-600" />
                <div className="flex-1 min-w-32">
                  <p className="truncate">{j.file.name}</p>
                  <p
                    aria-live="polite"
                    className={j.error ? "text-red-700" : "text-slate-600"}
                  >
                    {j.status}
                  </p>
                </div>
                {j.blob ? (
                  <Save blob={j.blob} name={filename(j.file)} />
                ) : (
                  <button className="text-blue-700" onClick={() => run([j])}>
                    Convert
                  </button>
                )}
                <button
                  aria-label={"Remove " + j.file.name}
                  onClick={() => {
                    setZip(undefined);
                    setJobs(jobs.filter((x) => x.id !== j.id));
                  }}
                >
                  <X size={18} />
                </button>
              </div>
            ))}
            <div className="flex flex-wrap gap-5 items-center py-4">
              {!!pending.length && (
                <button className="primary" onClick={() => run(pending)}>
                  Convert all to DOCX
                </button>
              )}
              {ready.length > 1 &&
                (zip ? (
                  <Save blob={zip} name="Documents.zip" />
                ) : (
                  <button onClick={pack}>Create ZIP</button>
                ))}
              <button
                onClick={() => {
                  setJobs([]);
                  setZip(undefined);
                  setError("");
                }}
              >
                Clear all
              </button>
            </div>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {!busy && (
          <FileUpload
            accept="application/pdf"
            description="Add PDFs"
            multiple
            maxSize={50 * 1024 * 1024}
            onFileSelect={(file) => {
              const id = ++counter.current;
              setJobs((list) => [
                ...list,
                {
                  id,
                  file,
                  status: "Ready · " + Math.ceil(file.size / 1024) + " KB",
                },
              ]);
            }}
          />
        )}
      </fieldset>
    </div>
  );
}
