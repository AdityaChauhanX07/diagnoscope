import { Link, Outlet, useLocation } from "react-router";
import { paths } from "../paths";
import { useData } from "./QuestionLayout";

export function EvidenceLayout() {
  const data = useData();
  const { pathname } = useLocation();
  const q = data.question;
  const links = [
    { to: paths.evidence(q), label: "Split view", active: pathname === paths.evidence(q) },
    ...(data.added.length
      ? [
          {
            to: paths.test(q, 1),
            label: "Added tests",
            active: pathname.startsWith(`${paths.evidence(q)}/tests`),
          },
        ]
      : []),
    { to: paths.compare(q), label: "Compare", active: pathname === paths.compare(q) },
    // A teacher's own class has no hand labels, ratings or cost study.
    ...(data.evaluation || data.hintRatings || data.cost
      ? [{ to: paths.accuracy(q), label: "Accuracy", active: pathname === paths.accuracy(q) }]
      : []),
  ];

  return (
    <>
      <nav className="subnav" aria-label="Evidence">
        <div className="subnav-inner">
          {links.map((l) => (
            <Link
              key={l.label}
              to={l.to}
              className={l.active ? "active" : ""}
              aria-current={l.active ? "page" : undefined}
            >
              {l.label}
            </Link>
          ))}
        </div>
      </nav>
      <Outlet context={data} />
    </>
  );
}
