import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../context/AuthContext.js';
import AuthField from '../components/auth/AuthField.jsx';
import { authError, validEmail, passwordError } from '../utils/auth.js';
import '../styles/auth.css';

export default function PasswordRecoveryPage() {
  const { forgotPassword, resetPassword } = useAuth();
  const [values, setValues] = useState({ email: '', code: '', password: '', confirmPassword: '' });
  const [reset, setReset] = useState(false), [pending, setPending] = useState(false);
  const [errors, setErrors] = useState({}), [message, setMessage] = useState(''), [error, setError] = useState('');
  const lock = useRef(false), controller = useRef(null);
  useEffect(() => { document.title = 'Password recovery | ElectronicGames'; return () => controller.current?.abort(); }, []);
  const change = event => setValues(old => ({ ...old, [event.target.name]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    const next = {};
    if (!validEmail(values.email.trim())) next.email = 'Enter a valid email address.';
    if (reset) {
      if (!/^\d{6}$/.test(values.code.trim())) next.code = 'Enter the six-digit code.';
      if (passwordError(values.password)) next.password = passwordError(values.password);
      if (values.password !== values.confirmPassword) next.confirmPassword = 'Passwords must match.';
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    lock.current = true; setPending(true); setError(''); setMessage(''); controller.current = new AbortController();
    try {
      const result = reset ? await resetPassword(values, { signal: controller.current.signal }) : await forgotPassword(values.email, { signal: controller.current.signal });
      if (controller.current.signal.aborted) return;
      if (result !== true) { setError(reset ? 'The code is invalid or expired, or the password could not be changed.' : 'Password recovery is unavailable. Please try later.'); return; }
      setMessage(reset ? 'Your password has been changed. You can now sign in.' : 'If this email belongs to an eligible confirmed account, a reset code will be sent. Codes expire after five minutes.');
      if (!reset) setReset(true);
      setValues(old => ({ ...old, code: '', password: '', confirmPassword: '' }));
    } catch (cause) { if (!controller.current.signal.aborted) setError(authError(cause)); }
    finally { lock.current = false; if (!controller.current.signal.aborted) setPending(false); }
  }
  return <section className="auth-page container"><div className="auth-card">
    <h1>Reset your password</h1><p className="auth-intro">Password recovery is available for accounts with a confirmed email address.</p>
    {message && <p className="auth-success" role="status">{message}</p>}
    {error && <p className="auth-error" role="alert">{error}</p>}
    <form onSubmit={submit} noValidate aria-busy={pending}><fieldset disabled={pending}>
      <AuthField name="email" label="Email" type="email" autoComplete="email" value={values.email} onChange={change} error={errors.email} required />
      {reset && <>
        <AuthField name="code" label="Reset code" autoComplete="one-time-code" inputMode="numeric" value={values.code} onChange={change} error={errors.code} required />
        <AuthField name="password" label="New password" password autoComplete="new-password" value={values.password} onChange={change} error={errors.password} required />
        <AuthField name="confirmPassword" label="Confirm password" password autoComplete="new-password" value={values.confirmPassword} onChange={change} error={errors.confirmPassword} required />
      </>}
      <button type="submit" className="button button-navy auth-submit" disabled={pending}>{pending ? 'Submitting…' : reset ? 'Reset password' : 'Send reset code'}</button>
    </fieldset></form>
    {!reset && <button className="auth-text-link" onClick={() => setReset(true)}>I already have a code</button>}
    <p className="auth-switch"><Link className="auth-text-link" to="/login">Back to sign in</Link></p>
  </div></section>;
}
