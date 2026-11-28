import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { CheckCircle2, ChevronDown, LayoutDashboard, LogOut, ShoppingBag, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { getDashboardPath } from '../../config/dashboardNavigation.js';
import { canCustomerCheckout } from '../../utils/auth.js';
import '../../styles/header-account.css';

function SignedInAccount({ user, logout }) {
  const location = useLocation();
  const navigate = useNavigate();
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const initialFocus = useRef('first');
  const [openRoute, setOpenRoute] = useState(null);
  // A route change closes the menu without creating another authentication state.
  const open = openRoute === location.key;
  const name = typeof user.name === 'string' ? user.name.trim() : '';
  const label = name || 'Signed in';
  const dashboardPath = getDashboardPath(user);
  const close = useCallback((restoreFocus = false) => {
    setOpenRoute(null);
    if (restoreFocus) trigger.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const items = menu.current.querySelectorAll('[role="menuitem"]');
    items[initialFocus.current === 'last' ? items.length - 1 : 0]?.focus();
    const outside = event => {
      if (!root.current?.contains(event.target)) close();
    };
    const escape = event => {
      if (event.key === 'Escape') { event.preventDefault(); close(true); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, close]);

  function openMenu(position = 'first') {
    initialFocus.current = position;
    setOpenRoute(location.key);
  }
  function menuKeys(event) {
    if (event.key === 'Tab') {
      close(true);
      if (event.shiftKey) event.preventDefault();
      return;
    }
    const items = [...menu.current.querySelectorAll('[role="menuitem"]')];
    const current = items.indexOf(document.activeElement);
    const index = { ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[event.key];
    if (index !== undefined) { event.preventDefault(); items[index]?.focus(); }
  }
  function signOut() {
    close();
    logout();
    navigate('/', { replace: true });
  }
  return <div className="header-account" ref={root}>
    <button type="button" ref={trigger} id={id + '-trigger'}
      className="header-action account-action header-account-trigger"
      aria-label={`${label}, account menu`} aria-haspopup="menu" aria-expanded={open}
      aria-controls={id + '-menu'} onClick={() => open ? close(true) : openMenu()}
      onKeyDown={event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault(); openMenu(event.key === 'ArrowUp' ? 'last' : 'first');
        }
      }}>
      <span className="header-account-copy">
        <span className="header-account-name" dir="auto" title={label}>{label}</span>
        <span className="header-account-status"><CheckCircle2 aria-hidden="true" />Signed in</span>
      </span>
      <UserRound className="header-account-user" aria-hidden="true" />
      <ChevronDown className="header-account-chevron" aria-hidden="true" />
    </button>
    <div ref={menu} id={id + '-menu'} role="menu" aria-labelledby={id + '-trigger'}
      className={`header-account-menu${open ? ' is-open' : ''}`} aria-hidden={!open} inert={!open}
      onKeyDown={menuKeys}>
      <Link to="/account" role="menuitem" tabIndex={-1} onClick={() => close(true)}><UserRound aria-hidden="true" />My Account</Link>
      {canCustomerCheckout(user) && <Link to="/account/orders" role="menuitem" tabIndex={-1} onClick={() => close(true)}><ShoppingBag aria-hidden="true" />My Orders</Link>}
      {dashboardPath && <Link to={dashboardPath} role="menuitem" tabIndex={-1} onClick={() => close(true)} lang="ar" dir="rtl"><LayoutDashboard aria-hidden="true" />لوحة التحكم</Link>}
      <button type="button" role="menuitem" tabIndex={-1} onClick={signOut}><LogOut aria-hidden="true" />Logout</button>
    </div>
  </div>;
}

export default function HeaderAccount() {
  const auth = useAuth();
  if (auth?.user) return <SignedInAccount key={auth.user.id} user={auth.user} logout={auth.logout} />;
  return <Link to="/login" state={{ from: '/account' }} className="header-action account-action header-account-guest" aria-label="Account: sign in">
    <UserRound aria-hidden="true" /><span>Account</span>
  </Link>;
}
