import { Link } from "react-router";

export function Forbidden() {
  return (
    <div className="doc">
      <title>No access · Nightjar</title>
      <h1>You don&rsquo;t have access to this page</h1>
      <p className="meta">Your role does not allow it. An admin can change that.</p>
      <p>
        <Link to="/">Back to the overview</Link>
      </p>
    </div>
  );
}
