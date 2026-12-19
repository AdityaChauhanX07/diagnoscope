import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-serif/500.css";
import "@fontsource/ibm-plex-serif/600.css";
import "./styles.css";

import { lazy, StrictMode, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { Shell } from "./components/Shell";
import { EvidenceLayout } from "./pages/EvidenceLayout";
import { Home } from "./pages/Home";
import { NotFound } from "./pages/NotFound";
import { QuestionLayout } from "./pages/QuestionLayout";

// Each page loads on first visit, so the home page doesn't pay for charts and
// syntax highlighting.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((module) => ({ default: module[name] })));

const About = page(() => import("./pages/About"), "About");
const Assignments = page(() => import("./pages/Assignments"), "Assignments");
const YourClass = page(() => import("./pages/YourClass"), "YourClass");
const Compare = page(() => import("./pages/Compare"), "Compare");
const Evaluation = page(() => import("./pages/Evaluation"), "Evaluation");
const Flags = page(() => import("./pages/Flags"), "Flags");
const Mistake = page(() => import("./pages/Mistake"), "Mistake");
const Mistakes = page(() => import("./pages/Mistakes"), "Mistakes");
const Remaining = page(() => import("./pages/Remaining"), "Remaining");
const SplitView = page(() => import("./pages/SplitView"), "SplitView");
const TestCard = page(() => import("./pages/TestCard"), "TestCard");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="q/:n" element={<QuestionLayout />}>
            <Route index element={<Mistakes />} />
            <Route path="mistakes/:group" element={<Mistake />} />
            <Route path="remaining" element={<Remaining />} />
            <Route path="flagged" element={<Flags />} />
            <Route path="check" element={<Navigate to="../flagged" replace />} />
            <Route path="evidence" element={<EvidenceLayout />}>
              <Route index element={<SplitView />} />
              <Route path="tests/:round" element={<TestCard />} />
              <Route path="compare" element={<Compare />} />
              <Route path="evaluation" element={<Evaluation />} />
              <Route path="accuracy" element={<Navigate to="../evaluation" replace />} />
            </Route>
          </Route>
          <Route path="assignments" element={<Assignments />} />
          <Route path="your-class" element={<YourClass />} />
          <Route path="about" element={<About />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
