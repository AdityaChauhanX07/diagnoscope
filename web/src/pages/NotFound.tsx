import { Link } from "react-router";

export function NotFound() {
  return (
    <div className="page">
      <div className="empty">
        <h2>Nothing here</h2>
        <p className="muted">
          <Link to="/">Back to the assignments</Link>
        </p>
      </div>
    </div>
  );
}
