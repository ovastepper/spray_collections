import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { request } from '../Services/client';
import { useCart } from '../context/CartContext';

export function Security() {
  const { currentUser, mailReady } = useCart();
  const [secret, setSecret] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const enabled = currentUser.factorEnabled;
  async function run(path, body) {
    setBusy(true);
    try {
      const result = await request('/auth/' + path, body);
      if (result.secret) {
        setSecret(result.secret);
        setMessage(
          'Enter this private key in your authenticator app, then confirm the code within ten minutes.',
        );
      } else if (path === 'link') setMessage('Check your inbox for a verification link.');
      else location.assign('/dashboard');
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="surface-panel p-5 mb-6">
      <summary className="cursor-pointer font-semibold">Account security</summary>
      <div className="grid gap-4 mt-4 max-w-md">
        {currentUser.verified ? (
          <p>Email verified</p>
        ) : (
          mailReady && (
            <button
              disabled={busy}
              className="secondary-button"
              onClick={() => run('link', { kind: 'verify' })}
            >
              Verify email
            </button>
          )
        )}
        <form
          className="order-delivery-form"
          onSubmit={(e) => {
            e.preventDefault();
            run('factor', {
              ...Object.fromEntries(new FormData(e.currentTarget)),
              action: enabled ? 'disable' : secret ? 'confirm' : 'begin',
            });
          }}
        >
          <h3>Two-step sign-in is {enabled ? 'on' : 'off'}</h3>
          <label>
            Current password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              className="field-control"
              required
            />
          </label>
          {secret && <code className="break-all select-all">{secret}</code>}
          {(secret || enabled) && (
            <label>
              Authenticator code
              <input
                name="code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                autoComplete="one-time-code"
                className="field-control"
                required
              />
            </label>
          )}
          <button className="primary-button" disabled={busy}>
            {enabled ? 'Disable two-step sign-in' : secret ? 'Confirm and sign out' : 'Set up authenticator'}
          </button>
        </form>
        <button className="secondary-button" disabled={busy} onClick={() => run('logout-all', {})}>
          Sign out on all devices
        </button>
        <p role="status">{message}</p>
      </div>
    </details>
  );
}

export function Recovery() {
  const { kind } = useParams();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const reset = kind === 'reset',
    verify = kind === 'verify';
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await request(reset || verify ? '/auth/redeem' : '/auth/link', {
        kind,
        token: location.hash.slice(1),
        ...Object.fromEntries(new FormData(e.currentTarget)),
      });
      setMessage(
        reset
          ? 'Password updated. Sign in again.'
          : verify
            ? 'Email verified.'
            : 'If the address is registered, check your email for a reset link.',
      );
      if (reset || verify) history.replaceState(null, '', location.pathname);
    } catch (error) {
      setMessage(error.message);
      setBusy(false);
    }
  }
  return (
    <main className="content-shell storefront-page">
      <form className="surface-panel p-6 mx-auto max-w-md order-delivery-form" onSubmit={submit}>
        <h1 className="store-section-title">{verify ? 'Verify email' : 'Reset password'}</h1>
        {!verify && (
          <label>
            {reset ? 'New password' : 'Email address'}
            <input
              type={reset ? 'password' : 'email'}
              name={reset ? 'password' : 'email'}
              minLength={reset ? 8 : undefined}
              className="field-control"
              required
            />
          </label>
        )}
        <button className="primary-button" disabled={busy}>
          {verify ? 'Confirm email' : reset ? 'Save password' : 'Send reset link'}
        </button>
        <p role="status">{message}</p>
        <Link className="store-text-link" to="/dashboard">
          My account
        </Link>
      </form>
    </main>
  );
}
