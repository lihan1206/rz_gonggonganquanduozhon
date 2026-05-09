import { useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Spin } from "antd";
import api from "./api";
import { clearAuth, getStoredToken, getStoredUser, saveAuth } from "./auth";
import ErrorBoundary from "./components/ErrorBoundary";
import DashboardPage from "./pages/DashboardPage";
import LoginPage from "./pages/LoginPage";

function ProtectedRoute({ children, token }) {
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  const [token, setToken] = useState(getStoredToken());
  const [user, setUser] = useState(getStoredUser());
  const [booting, setBooting] = useState(Boolean(token) && !user);

  useEffect(() => {
    const syncAuth = () => {
      const nextToken = getStoredToken();
      const nextUser = getStoredUser();
      setToken(nextToken);
      setUser(nextUser);
    };
    window.addEventListener("alarm:auth-change", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("alarm:auth-change", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setBooting(false);
      return;
    }
    if (user) {
      setBooting(false);
      return;
    }
    let active = true;
    api
      .get("/auth/me")
      .then((response) => {
        if (!active) return;
        const nextUser = response.data;
        setUser(nextUser);
        saveAuth(token, nextUser);
      })
      .catch(() => {
        if (!active) return;
        clearAuth();
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) {
          setBooting(false);
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (booting) {
    return (
      <div className="boot-screen">
        <Spin size="large" tip="正在加载系统数据..." />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/login" element={token ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route
          path="/"
          element={
            <ProtectedRoute token={token}>
              <DashboardPage user={user} onAuthChange={() => {
                setToken(getStoredToken());
                setUser(getStoredUser());
              }} />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}

