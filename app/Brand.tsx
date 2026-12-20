import Image from "next/image";

export default function Brand() {
  return (
    <a className="brand" href="/">
      <Image src="/foliowisp.svg" alt="" width={36} height={36} unoptimized />
      FolioWisp
    </a>
  );
}
