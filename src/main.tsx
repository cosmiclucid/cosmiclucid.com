import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.tsx";
import { LanguageProvider } from "./i18n/LanguageProvider";
import "./index.css";
import "./styles/globals.css";
import { ScrollToTop } from "./components/ScrollToTop";

import { listenHighlights } from './attribution';
listenHighlights();
const root = document.getElementById("root")!;

createRoot(root).render(
  <BrowserRouter>
    <ScrollToTop>
      <LanguageProvider><App /></LanguageProvider>
    </ScrollToTop>
  </BrowserRouter>
);
