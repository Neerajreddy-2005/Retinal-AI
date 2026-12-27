import { useEffect, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { titleFor } from "@/utils/titles";

const PAGES = [
  { to: "/", label: "Screening" },
  { to: "/about", label: "Results" },
  { to: "/contact", label: "Contact" },
];

// A medical cross with the R of RetinalAI. The same as public/favicon.svg.
const Mark = () => (
  <svg viewBox="0 0 36 36" className="h-8 w-8" aria-hidden="true">
    <path d="M13 2h10a2.5 2.5 0 0 1 2.5 2.5v6h6A2.5 2.5 0 0 1 34 13v10a2.5 2.5 0 0 1-2.5 2.5h-6v6A2.5 2.5 0 0 1 23 34H13a2.5 2.5 0 0 1-2.5-2.5v-6h-6A2.5 2.5 0 0 1 2 23V13a2.5 2.5 0 0 1 2.5-2.5h6v-6A2.5 2.5 0 0 1 13 2z" className="fill-mint" />
    <path d="M13.8 25.5v-15h5.4a4.3 4.3 0 0 1 0 8.6h-5.4M19.2 19.1l4.2 6.4" className="fill-none stroke-night" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Layout = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = titleFor(pathname);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-30 focus:bg-foam focus:p-2 focus:text-night">
        Skip to the page
      </a>
      <header className="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-night/80 to-transparent pb-6 text-foam">
        <div className="page flex items-center justify-between gap-x-2">
          <Link to="/" className="flex min-h-[4.5rem] items-center gap-2 text-lg sm:gap-2.5 sm:text-xl font-semibold tracking-[-0.03em]">
            <Mark />
            <span className="max-[352px]:sr-only">RetinalAI</span>
          </Link>
          <nav aria-label="Main" className="-mr-1.5 flex sm:-mr-4">
            {PAGES.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex min-h-[4.5rem] items-center px-1.5 text-[0.875rem] underline-offset-8 max-[352px]:px-1 max-[352px]:text-[0.8125rem] sm:px-4 sm:text-base ${isActive ? "font-semibold underline decoration-mint decoration-2" : "hover:underline"}`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="flex-grow outline-none">
        {children}
      </main>

      <footer className="bg-night text-mist">
        <div className="page grid gap-6 py-12 text-[0.9375rem] md:grid-cols-2 md:gap-16">
          <p>
            A student prototype by Venkat Neeraj Reddy, not for clinical use. The code is on{" "}
            <a className="link text-foam" href="https://github.com/Neerajreddy-2005/Retinal-AI" target="_blank" rel="noopener noreferrer">GitHub</a>.
          </p>
          <p>
            Sample photos, cropped and made smaller, all{" "}
            <a className="link text-foam" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>: ARMD and normal from{" "}
            <a className="link text-foam" href="https://www.mdpi.com/2306-5729/6/2/14" target="_blank" rel="noopener noreferrer">RFMiD</a>, by Samiksha Pachade
            and others, 2021; cataract from{" "}
            <a className="link text-foam" href="https://huggingface.co/datasets/RainyNight/CSDI" target="_blank" rel="noopener noreferrer">CSDI</a>, by Zixun Xie and
            others, 2025; diabetic retinopathy and glaucoma from the{" "}
            <a className="link text-foam" href="https://doi.org/10.17632/s9bfhswzjb.1" target="_blank" rel="noopener noreferrer">Eye Disease Image Dataset</a>, by
            Mohammad Riadur Rashid and others, 2024.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
