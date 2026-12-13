import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthForm } from './components/AuthForm';
import { useHashRoute } from './hooks/useHashRoute';
import { AdminPage } from './pages/AdminPage';
import { BookingPage } from './pages/BookingPage';
import './styles.css';

function Shell() {
  const { user, logout } = useAuth();
  const route = useHashRoute();

  if (!user) {
    return (
      <main className="page narrow">
        <header>
          <h1>Concert Tickets</h1>
          <p className="muted">Log in to book tickets</p>
        </header>
        <AuthForm />
      </main>
    );
  }

  const isAdmin = user.role === 'admin';
  const onAdminRoute = route === '#/admin';

  return (
    <>
      <nav className="topbar">
        <a href="#/" className={!onAdminRoute ? 'active' : ''}>
          Tickets
        </a>
        {isAdmin && (
          <a href="#/admin" className={onAdminRoute ? 'active' : ''}>
            Admin
          </a>
        )}
        <span className="spacer" />
        <span className="muted who">{user.email}</span>
        <button type="button" onClick={logout}>
          Log out
        </button>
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
