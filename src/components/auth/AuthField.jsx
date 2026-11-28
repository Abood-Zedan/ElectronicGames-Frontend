import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { PHONE_PREFIXES } from '../../utils/phone.js';

export default function AuthField({ name, label, value, onChange, error, password = false, hint, phonePrefix, onPrefixChange, prefixDisabled = false, ...props }) {
  const [visible, setVisible] = useState(false);
  const inputId = 'auth-' + name;
  return <div className="auth-field">
    <label htmlFor={inputId}>{label}</label>
    <div className={`auth-input-wrap${phonePrefix !== undefined ? ' auth-phone-input' : ''}`}>
      {phonePrefix !== undefined && <select name="phonePrefix" aria-label="Phone country code" value={phonePrefix} onChange={onPrefixChange} disabled={prefixDisabled} dir="ltr">
        {PHONE_PREFIXES.map(prefix => <option key={prefix} value={prefix}>{prefix}</option>)}
      </select>}
      <input {...props} id={inputId} name={name} value={value} onChange={onChange}
        type={password ? visible ? 'text' : 'password' : props.type || 'text'}
        dir={password ? 'ltr' : 'auto'} aria-invalid={Boolean(error)}
        aria-describedby={[error && inputId + '-error', hint && inputId + '-hint'].filter(Boolean).join(' ') || undefined} />
      {password && <button type="button" className="auth-password-toggle" onClick={() => setVisible(old => !old)}
        aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-controls={inputId} aria-pressed={visible}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>}
    </div>
    {hint && <p className="auth-hint" id={inputId + '-hint'}>{hint}</p>}
    {error && <p className="auth-field-error" id={inputId + '-error'}>{error}</p>}
  </div>;
}
