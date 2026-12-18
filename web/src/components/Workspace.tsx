import type { ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { useIndex } from "../data";
import { plural } from "../format";
import { summarize, useLocalClass } from "../local";
import { assignmentLabel, paths, YOUR_CLASS } from "../paths";
import { useReview } from "../review";
import type { QuestionData } from "../types";

type Item = { to: string; label: string; icon: ReactNode; count?: number; active: boolean };

/** One assignment's review: what to look at on the left, the page on the right. */
export function Workspace({ data }: { data: QuestionData }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { data: saved } = useIndex();
  const local = useLocalClass();
  const review = useReview(data);
  const q = data.question;
  const rest = pathname.slice(paths.mistakes(q).length);

  const options = [...(saved ?? []), ...(local ? [summarize(local)] : [])];
  // Switching assignments keeps the page, not the mistake or test, which the
  // other assignment doesn't have.
  const samePage = rest
    .replace(/^\/mistakes\/.*/, "")
    .replace(/^\/evidence\/tests\/.*/, "/evidence");

  const reviewLinks: Item[] = [
    {
      to: paths.mistakes(q),
      label: "Mistakes",
      icon: <ListIcon />,
      count: review.mistakes.length,
      active: rest === "" || rest.startsWith("/mistakes"),
    },
    {
      to: paths.check(q),
      label: "Needs a look",
      icon: <FlagIcon />,
      count: data.counts.flagged,
      active: rest === "/check",
    },
  ];
  const evidenceLinks: Item[] = [
    {
      to: paths.evidence(q),
      label: "Split view",
      icon: <SplitIcon />,
      active: rest === "/evidence",
    },
    ...(data.added.length
      ? [
          {
            to: paths.test(q, 1),
            label: "Added tests",
            icon: <TestIcon />,
            count: data.added.length,
            active: rest.startsWith("/evidence/tests"),
          },
        ]
      : []),
    {
      to: paths.compare(q),
      label: "Compare",
      icon: <CompareIcon />,
      active: rest === "/evidence/compare",
    },
    // A teacher's own class has no hand labels, ratings or cost study.
    ...(data.evaluation || data.hintRatings || data.cost
      ? [
          {
            to: paths.accuracy(q),
            label: "Accuracy",
            icon: <TargetIcon />,
            active: rest === "/evidence/accuracy",
          },
        ]
      : []),
  ];

  const total = review.mistakes.length;
  const done = review.approved.length;

  return (
    <div className="workspace">
      <aside className="sidebar" aria-label="Assignment">
        <div className="side-assignment">
          <p className="side-label">{assignmentLabel(q)}</p>
          {options.length > 1 ? (
            <select
              className="select side-select"
              aria-label="Assignment"
              value={q}
              onChange={(e) => navigate(`${paths.mistakes(Number(e.target.value))}${samePage}`)}
            >
              {options.map((o) => (
                <option key={o.question} value={o.question}>
                  {o.question === YOUR_CLASS ? `Your class: ${o.title}` : o.title}
                </option>
              ))}
            </select>
          ) : (
            <p className="side-title">{data.title}</p>
          )}
          <p className="mono small muted">{data.function}()</p>
        </div>

        <nav className="side-nav" aria-label="Sections">
          <p className="side-label">Review</p>
          {reviewLinks.map((item) => (
            <SideLink key={item.label} item={item} />
          ))}
          <p className="side-label">How we know</p>
          {evidenceLinks.map((item) => (
            <SideLink key={item.label} item={item} />
          ))}
        </nav>

        {total > 0 && (
          <div className="side-progress">
            <p className="small">
              <strong>
                {done} of {total}
              </strong>{" "}
              messages approved
            </p>
            <div
              className="meter"
              role="progressbar"
              aria-label="Messages approved"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
            >
              <span style={{ width: `${(100 * done) / total}%` }} />
            </div>
            <button className="button primary" disabled={!done} onClick={review.exportCsv}>
              <DownloadIcon /> Export {done ? plural(done, "message") : "messages"}
            </button>
            <p className="side-note">CSV, one row per student. Saved in this browser only.</p>
          </div>
        )}
      </aside>
      <div className="workspace-main">
        <Outlet context={data} />
      </div>
    </div>
  );
}

function SideLink({ item }: { item: Item }) {
  return (
    <Link
      to={item.to}
      className={`side-link ${item.active ? "active" : ""}`}
      aria-current={item.active ? "page" : undefined}
    >
      {item.icon}
      <span>{item.label}</span>
      {item.count ? <span className="side-count">{item.count}</span> : null}
    </Link>
  );
}

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    className="side-icon"
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const ListIcon = () => (
  <Icon>
    <path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01" />
  </Icon>
);

const FlagIcon = () => (
  <Icon>
    <path d="M3 14V2.5M3 2.5h8.5l-2 3 2 3H3" />
  </Icon>
);

const SplitIcon = () => (
  <Icon>
    <path d="M2 3h12M2 8h5M9 8h5M2 13h2.5M6.5 13h2.5M11 13h3" />
  </Icon>
);

const TestIcon = () => (
  <Icon>
    <path d="M6 2v4.5L2.5 13a1 1 0 0 0 .9 1.5h9.2a1 1 0 0 0 .9-1.5L10 6.5V2M5 2h6M4.5 10h7" />
  </Icon>
);

const CompareIcon = () => (
  <Icon>
    <rect x="2" y="2.5" width="5" height="11" rx="1" />
    <rect x="9" y="2.5" width="5" height="11" rx="1" />
  </Icon>
);

const TargetIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="6" />
    <circle cx="8" cy="8" r="2.5" />
  </Icon>
);

const DownloadIcon = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11" />
  </svg>
);
