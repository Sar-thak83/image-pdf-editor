"use client";
import Brand from "../Brand";
import { useState } from "react";
import {
  ArrowLeft,
  Eraser,
  Palette,
  FileText,
  ShieldCheck,
} from "lucide-react";
import BackgroundRemover from "../components/BackgroundRemover";
import BackgroundChanger from "../components/BackgroundChanger";
import PDFToDocxConverter from "../components/pdfToDocx";
import "@fontsource-variable/inter";
import "../style.css";
import "./photo.css";

const tools = [
  ["Remove background", Eraser, BackgroundRemover],
  ["Change background", Palette, BackgroundChanger],
  ["PDF to DOCX", FileText, PDFToDocxConverter],
] as const;

export default function PhotoTools() {
  const [active, setActive] = useState(0);
  const Tool = tools[active][2];
  return (
    <main className="site photo">
      <header>
        <div className="wrap row">
          <Brand />
          <a className="return" href="/">
            <ArrowLeft size={17} />
            All PDF tools
          </a>
        </div>
      </header>
      <div className="wrap studio">
        <aside>
          <h1>Photo tools</h1>
          {["Photos", "Documents"].map((group, i) => (
            <section key={group}>
              <h3>{group}</h3>
              {tools.map(
                ([title, Icon], index) =>
                  index < 2 === (i === 0) && (
                    <button
                      key={title}
                      aria-pressed={active === index}
                      onClick={() => setActive(index)}
                    >
                      <Icon size={19} />
                      {title}
                    </button>
                  ),
              )}
            </section>
          ))}
          <select
            aria-label="Choose tool"
            value={active}
            onChange={(e) => setActive(+e.target.value)}
          >
            {tools.map(([name], i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </aside>
        <section className="editor" key={active}>
          <Tool />
          {active < 2 && (
            <p className="device">
              <ShieldCheck size={17} />
              Your photo stays on this device
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
