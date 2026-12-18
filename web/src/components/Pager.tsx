import type { ReactNode } from "react";
import { Link } from "react-router";

export function PagerLink({
  to,
  label,
  children,
}: {
  to: string | undefined;
  label: string;
  children: ReactNode;
}) {
  return to ? (
    <Link className="icon-button" to={to} aria-label={label} title={label}>
      {children}
    </Link>
  ) : (
    <span className="icon-button disabled" aria-hidden="true">
      {children}
    </span>
  );
}

export const Arrow = ({ left }: { left?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
    <path
      d={left ? "M13 8H3.5M7.5 3.5 3 8l4.5 4.5" : "M3 8h9.5M8.5 3.5 13 8l-4.5 4.5"}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
