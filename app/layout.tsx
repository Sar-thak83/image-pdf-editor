import "./globals.css";
import type { Metadata } from "next";


export const metadata: Metadata = {
  title: "FolioWisp — PDF & Photo Tools",
  description:
    "Convert and edit PDFs and photos locally in your browser with FolioWisp.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
