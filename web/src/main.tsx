import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles.css";

import { lazy, StrictMode, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router";
import { Shell } from "./components/Shell";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { QuestionLayout } from "./pages/QuestionLayout";

// Each page loads on first visit, so the home page doesn't pay for charts and
// syntax highlighting.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((module) => ({ default: module[name] })));

const About = page(() => import("./pages/About"), "About");
const Compare = page(() => import("./pages/Compare"), "Compare");
const Evaluation = page(() => import("./pages/Evaluation"), "Evaluation");
const Flags = page(() => import("./pages/Flags"), "Flags");
const Patterns = page(() => import("./pages/Patterns"), "Patterns");
const SplitView = page(() => import("./pages/SplitView"), "SplitView");
const TestCard = page(() => import("./pages/TestCard"), "TestCard");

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
