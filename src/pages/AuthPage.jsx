import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { ArrowRight, CheckCircle2, LockKeyhole } from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import AuthField from '../components/auth/AuthField.jsx';
import { authError, authFieldErrors, loginDestination, safeDestination, validateAuthForm } from '../utils/auth.js';
import '../styles/auth.css';
import { composePhoneNumber } from '../utils/phone.js';

const initial = { identifier: '', fullName: '', phoneNumber: '', email: '', password: '', confirmPassword: '', phonePrefix: '+970', legacyPhone: false };
export default function AuthPage({ register = false }) {
  const auth = useAuth();
  const location = useLocation();
  const returnTo = safeDestination(location.state?.from || new URLSearchParams(location.search).get('returnTo'), '');
  const destination = loginDestination(auth.user, returnTo);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const controller = useRef(null);
  const form = useRef(null);
  useEffect(() => {
    document.title = `${register ? 'Create account' : 'Sign in'} | ElectronicGames`;
    return () => controller.current?.abort();
  }, [register]);
  if (auth.user) return <Navigate to={destination} replace />;
  function change(event) {
    const { name, value, type, checked } = event.target;
    setValues(old => ({ ...old, [name]: type === 'checkbox' ? checked : value }));
    setErrors(old => ({ ...old, [name]: '' }));
  }
  function showErrors(next) {
    setErrors(next);
    queueMicrotask(() => form.current?.querySelector(`[name="${Object.keys(next)[0]}"]`)?.focus());
  }
  async function submit(event) {
    event.preventDefault();
    if (locked.current) return;
    const next = validateAuthForm(values, register);
    if (Object.keys(next).length) { showErrors(next); return; }
    const submitted = { ...values };
    if (register) submitted.phoneNumber = composePhoneNumber(values.phonePrefix, values.phoneNumber);
    else if (!values.identifier.includes('@') && !values.legacyPhone) submitted.identifier = composePhoneNumber(values.phonePrefix, values.identifier);
    locked.current = true;
    setPending(true); setError('');
    controller.current = new AbortController();
    try {
      if (register) {
        const message = await auth.register(submitted, { signal: controller.current.signal });
        if (controller.current.signal.aborted) return;
        setSuccess(typeof message === 'string' ? message : 'Registration completed. Sign in to continue.');
        setValues(initial);
      } else await auth.login(submitted, { signal: controller.current.signal });
    } catch (cause) {
      if (controller.current.signal.aborted) return;
      showErrors(authFieldErrors(cause)); setError(authError(cause, register));
    } finally {
      locked.current = false;
      if (!controller.current.signal.aborted) setPending(false);
    }
  }
  const returnQuery = returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : '';
  const loginTo = `/login${returnQuery}`;
  const registerTo = `/register${returnQuery}`;
  const emailLogin = !register && values.identifier.includes('@');
  let phoneHint = 'Select a calling code and enter your local number. A leading local 0 and formatting separators are omitted from the submitted number.';
  if (emailLogin) phoneHint = 'Email sign-in does not use the calling code.';
  else if (!register && values.legacyPhone) phoneHint = 'Your number is sent exactly as entered, with outer spaces trimmed, to match an existing account.';
  else {
    try { phoneHint = `Will be sent as ${composePhoneNumber(values.phonePrefix, register ? values.phoneNumber : values.identifier)}. Your input stays unchanged; a leading local 0 and formatting separators are omitted on submission.`; }
    catch { /* Show validation feedback on submission, not while typing. */ }
  }
  return <section className="auth-page container"><div className="auth-card">
    <span className="auth-eyebrow"><LockKeyhole size={16} aria-hidden="true" /> YOUR WORLD. YOUR GAME.</span>
    <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
    <p className="auth-intro">{register ? 'Save your favorites and keep your gaming essentials together.' : 'Sign in to your ElectronicGames account.'}</p>
    {success ? <div className="auth-success" role="status">
      <CheckCircle2 size={30} aria-hidden="true" /><h2>Account created</h2><p dir="auto">{success}</p>
      <p>If the store requires email confirmation, follow its confirmation instructions before signing in.</p>
      <Link to={loginTo} className="button button-navy">Continue to sign in <ArrowRight size={17} /></Link>
    </div> : <form ref={form} onSubmit={submit} noValidate aria-busy={pending}>
      {(error || (!register && auth.message)) && <div className="auth-error" role="alert" dir="auto">{error || auth.message}</div>}
      <fieldset disabled={pending}>
        {register ? <>
          <AuthField name="fullName" label="Full name" value={values.fullName} onChange={change} error={errors.fullName} autoComplete="name" required />
          <AuthField name="phoneNumber" label="Phone number" type="tel" value={values.phoneNumber} onChange={change} error={errors.phoneNumber} autoComplete="tel-national" required phonePrefix={values.phonePrefix} onPrefixChange={change} hint={phoneHint} />
          <AuthField name="email" label="Email (optional)" type="email" value={values.email} onChange={change} error={errors.email} autoComplete="email" />
        </> : <>
          <AuthField name="identifier" label="Phone number or email" value={values.identifier} onChange={change} error={errors.identifier} autoComplete="username" required phonePrefix={values.phonePrefix} onPrefixChange={change} prefixDisabled={emailLogin || values.legacyPhone} hint={phoneHint} />
          <label className="auth-legacy-phone"><input type="checkbox" name="legacyPhone" checked={values.legacyPhone} onChange={change} disabled={emailLogin} />Use my phone number exactly as registered</label>
        </>}
        <AuthField name="password" label="Password" password value={values.password} onChange={change} error={errors.password}
          autoComplete={register ? 'new-password' : 'current-password'} required hint={register ? 'At least 6 characters, with uppercase, lowercase and a number.' : undefined} />
        {register && <AuthField name="confirmPassword" label="Confirm password" password value={values.confirmPassword} onChange={change} error={errors.confirmPassword} autoComplete="new-password" required />}
        {!register && <Link className="auth-text-link auth-forgot" to="/forgot-password">Forgot password?</Link>}
        <button type="submit" className="button button-navy auth-submit" disabled={pending}>
          {pending ? register ? 'Creating account…' : 'Signing in…' : register ? 'Create account' : 'Sign in'}<ArrowRight size={17} aria-hidden="true" />
        </button>
      </fieldset>
    </form>}
    {!success && <p className="auth-switch">{register ? 'Already have an account?' : 'New to ElectronicGames?'}{' '}
      <Link className="auth-text-link" to={register ? loginTo : registerTo}>{register ? 'Sign in' : 'Create an account'}</Link>
    </p>}
    <p className="auth-guest-note">Just browsing? <Link className="auth-text-link" to="/shop">Continue as a guest</Link></p>
  </div></section>;
}
