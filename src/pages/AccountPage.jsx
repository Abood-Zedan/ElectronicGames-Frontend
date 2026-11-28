import { Link } from 'react-router';
import { useAuth } from '../context/AuthContext.js';
import { useStore } from '../context/StoreContext.js';
import '../styles/auth.css';

export default function AccountPage() {
  const { user, logout } = useAuth();
  const { shoppingLoading, shoppingError, shoppingIssues = [], refreshShopping, shoppingBusy } = useStore();
  return <section className="auth-page container"><div className="auth-card account-card">
    <span className="auth-eyebrow">ELECTRONICGAMES ACCOUNT</span>
    <h1>Welcome{user.name ? ', ' + user.name : ''}</h1>
    <p className="auth-intro">You are signed in.</p>
    <dl className="account-details">
      {user.phoneNumber && <><dt>Phone number</dt><dd dir="ltr">{user.phoneNumber}</dd></>}
      {user.email && <><dt>Email</dt><dd dir="auto">{user.email}</dd></>}
      <dt>Account role</dt><dd>{user.roles.join(', ')}</dd>
    </dl>
    {shoppingLoading && <p role="status">Loading your account cart and wishlist…</p>}
    {shoppingError && <div className="auth-error" role="alert"><p>{shoppingError}</p><button className="auth-text-link" onClick={refreshShopping} disabled={shoppingBusy}>Reload account data</button></div>}
    {shoppingIssues.length > 0 && <div className="auth-error" role="status"><h2>Saved items need attention</h2><ul>{shoppingIssues.map((issue, index) => <li key={index}>{issue}</li>)}</ul><p>No uncertain cart merge will be resent automatically. Please contact the store to reconcile an unconfirmed merge.</p></div>}
    <div className="auth-account-actions"><Link to="/shop" className="button button-navy">Continue shopping</Link><button className="auth-text-link" onClick={() => logout()}>Sign out</button></div>
  </div></section>;
}
