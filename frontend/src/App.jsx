import { useCallback, useEffect, useState } from "react";
import api from "./services/api";
import Login from "./components/Login";
import Register from "./components/Register";
import ChatDashboard from "./components/ChatDashboard";

function readStoredUser() {
  try {
    const token = localStorage.getItem("token");
    const rawUser = localStorage.getItem("user");
    if (!token || !rawUser) return null;
    return JSON.parse(rawUser);
  } catch {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    return null;
  }
}

function App() {
  const [user, setUser] = useState(readStoredUser);
  const [showRegister, setShowRegister] = useState(false);
  const [authNotice, setAuthNotice] = useState(null);
  const [verifyingSession, setVerifyingSession] = useState(() =>
    Boolean(localStorage.getItem("token"))
  );

  const handleLogout = useCallback((notice = null) => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setAuthNotice(notice);
  }, []);

  // Listen for expired-token events from Axios interceptor
  useEffect(() => {
    const onAuthExpired = () => {
      handleLogout({
        type: "error",
        text: "Your session expired. Please log in again.",
      });
    };

    window.addEventListener("auth:expired", onAuthExpired);
    return () => window.removeEventListener("auth:expired", onAuthExpired);
  }, [handleLogout]);

  // Verify existing token on startup so stale sessions are cleared safely
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      return;
    }

    let cancelled = false;
    api
      .get("/users/profile")
      .then((res) => {
        if (cancelled) return;
        localStorage.setItem("user", JSON.stringify(res.data));
        setUser(res.data);
      })
      .catch(() => {
        if (cancelled) return;
        handleLogout();
      })
      .finally(() => {
        if (!cancelled) setVerifyingSession(false);
      });

    return () => {
      cancelled = true;
    };
  }, [handleLogout]);

  const handleLogin = (userData) => {
    localStorage.setItem("user", JSON.stringify(userData));
    setAuthNotice(null);
    setUser(userData);
  };

  const handleUserUpdated = useCallback((updatedUser) => {
    localStorage.setItem("user", JSON.stringify(updatedUser));
    setUser(updatedUser);
  }, []);

  const handleSessionExpired = useCallback(() => {
    handleLogout({
      type: "error",
      text: "Your session expired. Please log in again.",
    });
  }, [handleLogout]);

  if (verifyingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">Restoring your session...</p>
        </div>
      </div>
    );
  }

  if (user) {
    return (
      <ChatDashboard
        currentUser={user}
        onUserUpdated={handleUserUpdated}
        onLogout={() => handleLogout(null)}
        onSessionExpired={handleSessionExpired}
      />
    );
  }

  return showRegister ? (
    <Register
      onRegister={() => {
        setAuthNotice({
          type: "success",
          text: "Account created successfully! Log in to start chatting.",
        });
        setShowRegister(false);
      }}
      onShowLogin={() => {
        setAuthNotice(null);
        setShowRegister(false);
      }}
    />
  ) : (
    <Login
      notice={authNotice}
      onLogin={handleLogin}
      onShowRegister={() => {
        setAuthNotice(null);
        setShowRegister(true);
      }}
    />
  );
}

export default App;
