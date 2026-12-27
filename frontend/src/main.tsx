import { createRoot, hydrateRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/host-grotesk/wght.css";
import App from "./App.tsx";
import "./index.css";

const root = document.getElementById("root")!;
const app = <BrowserRouter><App /></BrowserRouter>;

// prerender.ts writes the known pages into their HTML files. Any other address starts empty.
if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);
