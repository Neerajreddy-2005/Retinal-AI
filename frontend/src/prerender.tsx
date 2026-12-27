import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import App from "./App";
import { titleFor } from "./utils/titles";

export const render = (pathname: string) => ({
  html: renderToString(<StaticRouter location={pathname}><App /></StaticRouter>),
  title: titleFor(pathname),
});
