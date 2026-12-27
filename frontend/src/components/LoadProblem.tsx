import { Link } from "react-router";

/**
 * What a page shows when its data couldn't be loaded: "no access" or "not found" with a way
 * back, or the error with a "Try again" button.
 */
export default function LoadProblem({
  error,
  httpStatus,
  onRetry,
}: {
  error: string;
  httpStatus: number;
  onRetry: () => void;
}) {
  if (httpStatus === 403) {
    return (
      <div className="empty-state">
        <h1 className="page-title">No access</h1>
        <p>{error}</p>
        <Link to="/dashboard" className="button">
          Go to Home
        </Link>
      </div>
    );
  }
  if (httpStatus === 404) {
    return (
      <div className="empty-state">
        <h1 className="page-title">Not found</h1>
        <p>{error}</p>
        <Link to="/courses" className="button">
          Browse courses
        </Link>
      </div>
    );
  }
  return (
    <div className="alert alert-error" role="alert">
      <p className="alert-title">This page couldn't be loaded.</p>
      <p>{error}</p>
      <p>
        <button type="button" className="link-button" onClick={onRetry}>
          Try again
        </button>
      </p>
    </div>
  );
}
