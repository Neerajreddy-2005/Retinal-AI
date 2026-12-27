import { useEffect, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";

const PAGES = [
  { to: "/", label: "Screening" },
  { to: "/about", label: "Results" },
  { to: "/contact", label: "Contact" },
];

const TITLES: Record<string, string> = {
  "/": "RetinalAI: check a retinal photo",
  "/about": "How often RetinalAI is right",
  "/contact": "Contact RetinalAI",
};

// A retina: the dark macula and, off to one side, the bright optic disc.
const Mark = () => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
    <circle cx="12" cy="12" r="12" className="fill-ink" />
    <circle cx="17" cy="11" r="3.5" className="fill-surface" />
    <circle cx="8" cy="12.5" r="1.5" className="fill-control" />
  </svg>
);

const Layout = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = TITLES[pathname] ?? "Page not found - RetinalAI";
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-10 focus:bg-surface focus:p-2">
        Skip to the page
      </a>
      <header className="border-b border-line bg-surface">
        <div className="page flex flex-wrap items-center justify-between gap-x-4">
          <Link to="/" className="flex min-h-[3.5rem] items-center gap-2 text-lg font-semibold">
            <Mark />
            RetinalAI
          </Link>
          <nav aria-label="Main" className="-mx-3 flex">
            {PAGES.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex min-h-[3.5rem] items-center px-3 text-sm sm:text-base ${isActive ? "font-medium text-ink" : "text-muted hover:text-ink"}`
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

      <footer className="mt-16 border-t border-line bg-surface">
        <div className="page grid gap-6 py-8 text-sm text-muted md:grid-cols-2">
          <p>
            A student prototype by Venkat Neeraj Reddy, not for clinical use. The code is on{" "}
            <a className="link" href="https://github.com/Neerajreddy-2005/Retinal-AI" target="_blank" rel="noopener noreferrer">GitHub</a>.
          </p>
          <p>
            Sample photos, cropped and made smaller:{" "}
            <a className="link" href="https://www.mdpi.com/2306-5729/6/2/14" target="_blank" rel="noopener noreferrer">RFMiD</a>, by
            Samiksha Pachade and others, 2021,{" "}
            <a className="link" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
