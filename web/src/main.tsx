import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { Shell } from "./components/Shell";
import { About } from "./pages/About";
import { Compare } from "./pages/Compare";
import { Evaluation } from "./pages/Evaluation";
import { Flags } from "./pages/Flags";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { Patterns } from "./pages/Patterns";
import { QuestionLayout } from "./pages/QuestionLayout";
import { SplitView } from "./pages/SplitView";
import { TestCard } from "./pages/TestCard";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="q/:n" element={<QuestionLayout />}>
            <Route index element={<SplitView />} />
            <Route path="tests/:round" element={<TestCard />} />
            <Route path="compare" element={<Compare />} />
            <Route path="patterns" element={<Patterns />} />
            <Route path="flags" element={<Flags />} />
            <Route path="evaluation" element={<Evaluation />} />
          </Route>
          <Route path="about" element={<About />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
