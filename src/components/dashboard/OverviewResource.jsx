export default function OverviewResource({ resource, label, children }) {
  if (resource.loading) return <div className="overview-loading" role="status" aria-label={`Loading ${label}`}>
    <span className="overview-skeleton" /><span className="overview-skeleton short" /><span className="sr-only">Loading {label}</span>
  </div>;
  if (resource.error) return <div className="overview-error" role="alert">
    <p>We couldn’t load {label}. Please try again.</p>
    <button type="button" onClick={resource.retry} aria-label={`Retry ${label}`}>Try again</button>
  </div>;
  return children(resource.data);
}
