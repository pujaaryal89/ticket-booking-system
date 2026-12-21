import { useState } from 'react';
import { useAuth } from '../auth/AuthContext';

export function AuthForm() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isLogin = mode === 'login';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(name, email, password);
        // Registering does not log in: switch to the login form, keep the
        // email filled in, and ask for the password again.
        setMode('login');
        setPassword('');
        setNotice('Account created. Please log in.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="card auth-form" onSubmit={handleSubmit}>
      <h2>{isLogin ? 'Log in' : 'Create account'}</h2>

      {!isLogin && (
        <label>
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
          />
        </label>
      )}
      <label>
        Email
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />
      </label>
      <label>
        Password
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          minLength={isLogin ? undefined : 8}
          maxLength={72}
          required
        />
      </label>

      {notice && <div className="notice">{notice}</div>}
      {error && <div className="alert">{error}</div>}

      <button type="submit" className="primary" disabled={submitting}>
        {submitting ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
      </button>

      <p className="muted switch">
        {isLogin ? 'New here? ' : 'Already have an account? '}
        <button
          type="button"
          className="link"
          onClick={() => {
            setMode(isLogin ? 'register' : 'login');
            setError(null);
            setNotice(null);
          }}
        >
          {isLogin ? 'Create an account' : 'Log in'}
        </button>
      </p>
    </form>
  );
}
