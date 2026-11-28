export default function ApiState({
  resource,
  label,
  empty = "Nothing to display yet.",
  loadingContent,
  children,
}) {
  if (resource.loading) {
    return loadingContent ?? (
      <div className="empty-results" role="status">
        Loading {label}...
      </div>
    );
  }
  if (resource.error) {
    return (
      <div className="empty-results" role="alert">
        <p>Unable to load {label}.</p>
        <button className="button button-navy" onClick={resource.retry}>
          Try again
        </button>
      </div>
    );
  }
  if (
    resource.data == null ||
    (Array.isArray(resource.data) && !resource.data.length)
  ) {
    return <div className="empty-results">{empty}</div>;
  }
  return children;
}
