import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { YOUR_CLASS } from "../paths";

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

export function Shell() {
  const { pathname, hash } = useLocation();
  const inClass = pathname.startsWith(`/q/${YOUR_CLASS}`);
  const inAssignment = pathname === "/assignments" || (pathname.startsWith("/q/") && !inClass);
  const [theme, toggleTheme] = useTheme();

  useEffect(() => {
    // A link to an anchor scrolls itself.
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand" aria-label="Diagnoscope home">
            <Logo />
            <span>Diagnoscope</span>
          </Link>
          <nav className="topnav" aria-label="Site">
            <NavLink to="/assignments" className={() => (inAssignment ? "active" : "")}>
              Assignments
            </NavLink>
            <NavLink to="/your-class">Your assignment</NavLink>
            <NavLink to="/about">How it works</NavLink>
          </nav>
          <button
            className="icon-button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <main>
        <Suspense fallback={<div className="page" aria-busy="true" />}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <span className="footer-brand">Diagnoscope</span>
          <Link to="/about">How it works</Link>
          {!inClass && (
            <span>
              Student programs from the{" "}
              <a href="https://github.com/githubhuyang/refactory">Refactory dataset</a> (LGPL-3.0).
            </span>
          )}
        </div>
      </footer>
    </>
  );
}

// One group splitting in two rows under a lens: the product's split view.
const Logo = () => (
  <svg className="logo" width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="14" cy="14" r="10.5" fill="none" stroke="currentColor" strokeWidth="3" />
    <path d="M22 22l6.5 6.5" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
    <rect x="8" y="9.4" width="12" height="3.2" rx="1" fill="currentColor" />
    <rect x="8" y="15.4" width="5.2" height="3.2" rx="1" fill="currentColor" />
    <rect x="14.4" y="15.4" width="2.6" height="3.2" rx="1" fill="currentColor" opacity="0.7" />
    <rect x="18.2" y="15.4" width="1.8" height="3.2" rx="0.9" fill="currentColor" opacity="0.5" />
  </svg>
);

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
