import type { ReactNode } from "react";

/** The dark top of every page but the first. */
const PageTop = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="bg-night pb-16 pt-36 text-foam md:pb-24 md:pt-48">
    <div className="page">
      <h1 className="max-w-[16ch] text-display font-light">{title}</h1>
      <p className="mt-6 max-w-[38rem] text-lg text-mist">{children}</p>
    </div>
  </div>
);

export default PageTop;
