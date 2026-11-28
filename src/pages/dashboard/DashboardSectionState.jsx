import { Link } from 'react-router';
import { Construction } from 'lucide-react';

export default function DashboardSectionState({ title, base, missing = false }) {
  return <section className="dashboard-section-state" aria-labelledby="dashboard-section-title">
    <Construction size={30} aria-hidden="true" />
    <h1 id="dashboard-section-title">{missing ? 'Dashboard page not found' : title}</h1>
    <p>{missing ? 'This dashboard route does not exist.' : 'This section is not implemented yet. Management tools will be added in a later approved phase.'}</p>
    <Link to={base} className="dashboard-return">Back to overview</Link>
  </section>;
}
