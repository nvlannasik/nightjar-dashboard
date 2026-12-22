import { Link } from "react-router";

export function NotFound() {
  return (
    <div className="doc">
      <title>Not found · Nightjar</title>
      <h1>Page not found</h1>
      <p className="meta">Nothing lives at this address.</p>
      <p>
        <Link to="/">Back to the overview</Link>
      </p>
    </div>
  );
}
