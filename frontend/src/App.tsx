import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthForm } from './components/AuthForm';
import { BookingPage } from './pages/BookingPage';
import './styles.css';

function Shell() {
  const { user, logout } = useAuth();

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

  return (
    <>
      <nav className="topbar">
        <a href="#/" className="active">
          Tickets
        </a>
        <span className="spacer" />
        <span className="muted who">{user.email}</span>
        <button type="button" onClick={logout}>
          Log out
        </button>
      </nav>
      <BookingPage />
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
