import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useIndex } from "../data";
import { summarize, useLocalClass } from "../local";
import { YOUR_CLASS } from "../paths";
import type { QuestionSummary } from "../types";

type Theme = "light" | "dark";

function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () =>
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      localStorage.setItem("theme", next);
      return next;
    });
  return [theme, toggle];
}

const SECTIONS: { path: string; label: string; count?: (q: QuestionSummary) => number }[] = [
  { path: "", label: "Mistakes", count: (q) => q.mistakes },
  { path: "/check", label: "Needs a look", count: (q) => q.flagged },
  { path: "/evidence", label: "How we know" },
];

const inSection = (rest: string, path: string) =>
  path ? rest.startsWith(path) : rest === "" || rest.startsWith("/mistakes");

export function Shell() {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const { data: saved } = useIndex();
  const local = useLocalClass();
  const [theme, toggleTheme] = useTheme();
  const index = saved && (local ? [...saved, summarize(local)] : saved);
  const current = pathname.match(/^\/q\/(\d+)/)?.[1];
  const summary = index?.find((q) => String(q.question) === current);
  const rest = current ? pathname.replace(/^\/q\/\d+/, "") : "";
  // Switching assignments keeps the section, not the mistake or test, which
  // the other assignment doesn't have.
  const sameSection = rest
    .replace(/^\/mistakes\/.*/, "")
    .replace(/^\/evidence\/tests\/.*/, "/evidence");

  useEffect(() => {
    // A link to an anchor scrolls itself.
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand" aria-label="Diagnoscope home">
            <img src="/favicon.svg" alt="" />
            <span>Diagnoscope</span>
          </Link>
          {current && (
            <nav className="tabs" aria-label="Sections">
              {SECTIONS.map((section) => {
                const active = inSection(rest, section.path);
                const count = summary && section.count?.(summary);
                return (
                  <Link
                    key={section.path}
                    to={`/q/${current}${section.path}`}
                    className={active ? "active" : ""}
                    aria-current={active ? "page" : undefined}
                  >
                    {section.label}
                    {count ? <span className="tab-count">{count}</span> : null}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="topbar-end">
            {current && index && index.length > 1 && (
              <select
                className="select"
                aria-label="Assignment"
                value={current}
                onChange={(e) => navigate(`/q/${e.target.value}${sameSection}`)}
              >
                {index.map((q) => (
                  <option key={q.question} value={q.question}>
                    {q.question === YOUR_CLASS ? `Your class: ${q.title}` : q.title}
                  </option>
                ))}
              </select>
            )}
            <NavLink to="/about" className="button">
              About
            </NavLink>
            <button
              className="icon-button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? <Sun /> : <Moon />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <Suspense fallback={<div className="page" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="footer">
        <div className="footer-inner">
          Diagnoscope. AI proposes, code execution verifies, teachers decide.
          {current !== String(YOUR_CLASS) && (
            <>
              {" "}
              Student programs are from the{" "}
              <a href="https://github.com/githubhuyang/refactory">Refactory dataset</a> (LGPL-3.0).
            </>
          )}
        </div>
      </footer>
    </>
  );
}

const Moon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <path
      d="M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5a5.8 5.8 0 1 0 7.1 7.1z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    />
  </svg>
);

const Sun = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3"
      stroke="currentColor"
      strokeWidth="1.5"
    />
  </svg>
);
