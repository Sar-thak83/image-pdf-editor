"use client";
import { useRef, useState } from "react";
import { Upload, FileText } from "lucide-react";
interface FileUploadProps {
  onFileSelect: (file: File) => void;
  accept: string;
  maxSize: number;
  description: string;
  multiple?: boolean;
}
export default function FileUpload({
  onFileSelect,
  accept,
  maxSize,
  description,
  multiple = false,
}: FileUploadProps) {
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const pdf = accept.includes("pdf");
  const limit = maxSize / 1024 / 1024;
  function select(files: FileList | null) {
    setError("");
    for (const file of Array.from(files || [])) {
      if (file.size > maxSize)
        setError("Choose a file up to " + limit + " MB.");
      else if (
        pdf
          ? file.type === "application/pdf" || /\.pdf$/i.test(file.name)
          : file.type.startsWith("image/")
      )
        onFileSelect(file);
      else setError(pdf ? "Choose a PDF document." : "Choose an image file.");
    }
  }
  return (
    <>
      <input
        ref={input}
        hidden
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => {
          select(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className={"photoDrop " + (over ? "dragging" : "")}
        aria-label={description}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          select(e.dataTransfer.files);
        }}
      >
        {pdf ? (
          <FileText size={64} color="#1463f7" />
        ) : (
          <span className="prints" aria-hidden="true">
            <svg viewBox="0 0 128 92">
              <rect width="128" height="92" fill="#a4d5ff" />
              <circle cx="94" cy="24" r="12" fill="white" />
              <path d="M0 66L38 28Q43 23 48 28L118 92H0" fill="#538fff" />
              <path d="M0 92Q61 75 89 52T128 43V92" fill="#1459df" />
            </svg>
          </span>
        )}
        <strong>
          {over
            ? "Drop to open"
            : "Drag and drop " +
              (multiple ? "your files" : pdf ? "your PDF" : "your photo") +
              " here"}
        </strong>
        <small>
          {pdf ? "PDF" : multiple ? "JPG or PNG" : "Image files"} · Up to{" "}
          {limit} MB{multiple ? " each" : ""}
        </small>
        <span className="primary">
          <Upload size={18} />
          Select {pdf ? "PDF" : multiple ? "images" : "photo"}
          {pdf && multiple ? "s" : ""}
        </span>
      </button>
      {error && (
        <p role="alert" className="text-red-700 text-center mt-4">
          {error}
        </p>
      )}
    </>
  );
}
