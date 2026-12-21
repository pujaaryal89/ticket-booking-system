import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthForm } from './components/AuthForm';
import { useHashRoute } from './hooks/useHashRoute';
import { AdminPage } from './pages/AdminPage';
import { BookingPage } from './pages/BookingPage';
import { EVENT_NAME } from './constants';
import './styles.css';

function Shell() {
  const { user, ready, logout } = useAuth();
  const route = useHashRoute();

  // Checking the refresh cookie: avoid flashing the login screen on reload.
  if (!ready) {
    return (
      <main className="auth-page">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  if (!user) {
    // Login / register: a single card centred in the window.
    return (
      <main className="auth-page">
        <div className="auth-card">
          <header className="auth-brand">
            <span className="brand-mark" aria-hidden="true">
              ♪
            </span>
            <h1>{EVENT_NAME}</h1>
            <p className="muted">Log in to book your tickets</p>
          </header>
          <AuthForm />
        </div>
      </main>
    );
  }

  const isAdmin = user.role === 'admin';
  const onAdminRoute = route === '#/admin';

  return (
    <>
      <nav className="topbar">
        <div className="topbar-inner">
          <a href="#/" className="brand">
            <span className="brand-mark small" aria-hidden="true">
              ♪
            </span>
            <span className="brand-name">{EVENT_NAME}</span>
          </a>
          <a href="#/" className={`nav-link${!onAdminRoute ? ' active' : ''}`}>
            Tickets
          </a>
          {isAdmin && (
            <a
              href="#/admin"
              className={`nav-link${onAdminRoute ? ' active' : ''}`}
            >
              Admin
            </a>
          )}
          <span className="spacer" />
          <span className="who">{user.email}</span>
          <button type="button" onClick={logout}>
            Log out
          </button>
        </div>
      </nav>
      {/* Hiding the link is only UX: the API enforces the admin role. */}
      {isAdmin && onAdminRoute ? <AdminPage /> : <BookingPage />}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
