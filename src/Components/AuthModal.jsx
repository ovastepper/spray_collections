import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiX } from 'react-icons/fi';
import { useCart } from '../context/CartContext';

const AccountDialog = ({ onClose, initialMode }) => {
  const { currentUser, signup, login, logout, mailReady } = useCart();
  const dialogRef = useRef(null);
  const firstFieldRef = useRef(null);
  const titleId = useId();
  const passwordHintId = useId();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSignup = mode === 'signup';

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    firstFieldRef.current?.focus();
  }, [mode]);

  const switchMode = () => {
    setError('');
    setShowPassword(false);
    setMode(isSignup ? 'signin' : 'signup');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;
    const fields = new FormData(event.currentTarget);
    const credentials = {
      email: fields.get('email'),
      password: fields.get('password'),
      code: fields.get('code'),
    };
    setError('');
    setIsSubmitting(true);

    const result = await (isSignup
      ? signup({ ...credentials, fullName: fields.get('fullName') })
      : login(credentials));

    if (!dialogRef.current?.open) return;
    setIsSubmitting(false);
    if (result.success) onClose();
    else setError(result.message);
  };

  const handleLogout = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      await logout();
      if (dialogRef.current?.open) onClose();
    } catch (logoutError) {
      setError(logoutError.message);
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="account-dialog surface-panel fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md overflow-y-auto"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="p-6 sm:p-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId}>{currentUser ? 'Your account' : isSignup ? 'Create an account' : 'Sign in'}</h2>
            {!currentUser && isSignup && (
              <p className="mt-2 text-sm text-slate-600">Add delivery details when you place an order.</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account dialog"
            className="store-icon-button -mt-1 -mr-1 shrink-0"
          >
            <FiX aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>

        {currentUser ? (
          <div className="space-y-4">
            <p className="break-words text-sm text-slate-600">{currentUser.email}</p>
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={handleLogout}
              disabled={isSubmitting}
              className="primary-button w-full"
            >
              {isSubmitting ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        ) : (
          <>
            <form key={mode} onSubmit={handleSubmit} aria-busy={isSubmitting} className="space-y-4">
              {isSignup && (
                <label className="block text-sm font-medium text-slate-800">
                  Full name
                  <input
                    ref={firstFieldRef}
                    name="fullName"
                    autoComplete="name"
                    required
                    maxLength={150}
                    className="field-control mt-2 text-base!"
                  />
                </label>
              )}
              <label className="block text-sm font-medium text-slate-800">
                Email address
                <input
                  ref={isSignup ? undefined : firstFieldRef}
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="field-control mt-2 text-base!"
                />
              </label>
              <div>
                <label
                  htmlFor={passwordHintId + '-field'}
                  className="block text-sm font-medium text-slate-800"
                >
                  Password
                </label>
                <div className="relative mt-2">
                  <input
                    id={passwordHintId + '-field'}
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    required
                    minLength={isSignup ? 8 : undefined}
                    aria-describedby={isSignup ? passwordHintId : undefined}
                    className="field-control pr-20! text-base!"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-1 my-auto h-11 rounded-lg px-3 text-sm font-semibold text-slate-700 hover:text-slate-950"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {isSignup && (
                  <p id={passwordHintId} className="mt-2 text-xs text-slate-600">
                    Use at least 8 characters.
                  </p>
                )}
              </div>
              {error && (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}
              {!isSignup && (
                <>
                  <details>
                    <summary className="cursor-pointer text-sm">Use authenticator code</summary>
                    <input
                      name="code"
                      aria-label="Authenticator code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      className="field-control"
                    />
                  </details>
                  {mailReady && (
                    <a href="/account/forgot" className="store-text-link">
                      Forgot password?
                    </a>
                  )}
                </>
              )}
              <button type="submit" disabled={isSubmitting} className="primary-button w-full">
                {isSignup
                  ? isSubmitting
                    ? 'Creating account…'
                    : 'Create account'
                  : isSubmitting
                    ? 'Signing in…'
                    : 'Sign in'}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 border-t border-slate-200 pt-3 text-sm">
              <p className="text-slate-600">
                {isSignup ? 'Already have an account?' : 'New to Cianelle Luxe?'}
              </p>
              <button
                type="button"
                onClick={switchMode}
                disabled={isSubmitting}
                className="rounded px-1 font-semibold text-slate-950 underline decoration-amber-600 underline-offset-4 disabled:opacity-50"
              >
                {isSignup ? 'Sign in' : 'Sign up'}
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>,
    document.body,
  );
};

const AuthModal = ({ isOpen, onClose, initialMode = 'signin' }) =>
  isOpen ? <AccountDialog onClose={onClose} initialMode={initialMode} /> : null;

export default AuthModal;
