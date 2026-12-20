"use client";
import Brand from "./Brand";
import { useState, useRef } from "react";
import {
  ShieldCheck,
  Upload,
  ArrowUpRight,
  ChevronDown,
  Menu,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import "@fontsource-variable/inter";
import "./style.css";
import Art from "./art";
import { tools } from "./tools";
const Workspace = dynamic(() => import("./workspace"), {
  ssr: false,
  loading: () => <p>Opening workspace…</p>,
});
const groups = ["All tools", "Convert", "Organize", "Edit", "View"];
export default function Home() {
  const [group, G] = useState(0),
    [job, J] = useState<{ id: number; files: File[] }>(),
    [drag, D] = useState(false),
    [menu, M] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function open(
    files: File[],
    id = files[0]?.type.startsWith("image") ? 1 : 12,
  ) {
    J({ id, files });
    M(false);
  }
  return (
    <main className="site">
      <header>
        <div className="wrap row">
          <Brand />
          <nav className={menu ? "shown" : ""}>
            {groups.slice(0, 4).map((g, i) => (
              <a
                href="#tools"
                key={g}
                onClick={() => {
                  G(i);
                  M(false);
                }}
              >
                {g}
                {!i && <ChevronDown size={15} />}
              </a>
            ))}
            <a href="/photo">Photo tools</a>
          </nav>
          <div className="secure">
            <ShieldCheck size={18} />
            Files stay on your device
          </div>
          <button
            className="mobile"
            aria-label="Toggle navigation"
            onClick={() => M(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <div className="wrap hero">
        <section>
          <h1>
            Every PDF tool
            <br />
            <em>you need.</em>
          </h1>
          <p>
            Convert, edit, compress, and organize your PDFs.
            <br />
            Fast, free, and private by design.
          </p>
          <button
            className={"drop " + (drag ? "over" : "")}
            onDragOver={(e) => {
              e.preventDefault();
              D(true);
            }}
            onDragLeave={() => D(false)}
            onDrop={(e) => {
              e.preventDefault();
              D(false);
              open(Array.from(e.dataTransfer.files));
            }}
            onClick={() => input.current?.click()}
          >
            <strong>
              <Upload size={19} />
              Select files
            </strong>
            {drag ? "Drop to open" : "or drop files here"}
          </button>
          <input
            hidden
            multiple
            ref={input}
            type="file"
            accept="application/pdf,image/*"
            onChange={(e) => {
              if (e.target.files?.length) open(Array.from(e.target.files));
              e.target.value = "";
            }}
          />
        </section>
        <Art />
      </div>
      <div id="tools" className="wrap">
        <div className="row">
          <h2>PDF tools</h2>
          <div className="filters">
            {groups.map((g, i) => (
              <button aria-pressed={group === i} key={g} onClick={() => G(i)}>
                {g}
              </button>
            ))}
          </div>
        </div>
        <div className="cards" key={group}>
          {tools.map(
            ([title, desc, Icon, color, k], id) =>
              (!group || group === k) && (
                <button
                  key={title}
                  onClick={() => open([], id)}
                  onPointerMove={(e) => {
                    const b = e.currentTarget.getBoundingClientRect();
                    e.currentTarget.style.setProperty(
                      "--tilt",
                      (6 * (e.clientX - b.left)) / b.width - 3 + "deg",
                    );
                  }}
                >
                  <div className={color}>
                    <Icon size={25} />
                  </div>
                  <ArrowUpRight size={18} />
                  <b>{title}</b>
                  {desc}
                </button>
              ),
          )}
        </div>
      </div>
      {job && <Workspace {...job} close={() => J(undefined)} />}
    </main>
  );
}
