const TITLES: Record<string, string> = {
  "/": "Eye screening",
  "/about": "Test results",
  "/contact": "Contact",
};

export const titleFor = (pathname: string) => `RetinalAI · ${TITLES[pathname] ?? "Page not found"}`;
