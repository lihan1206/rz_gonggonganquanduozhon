export function getStoredToken() {
  return window.localStorage.getItem("alarm_token");
}

export function getStoredUser() {
  const raw = window.localStorage.getItem("alarm_user");
  return raw ? JSON.parse(raw) : null;
}

export function saveAuth(token, user) {
  window.localStorage.setItem("alarm_token", token);
  window.localStorage.setItem("alarm_user", JSON.stringify(user));
  window.dispatchEvent(new Event("alarm:auth-change"));
}

export function clearAuth() {
  window.localStorage.removeItem("alarm_token");
  window.localStorage.removeItem("alarm_user");
  window.dispatchEvent(new Event("alarm:auth-change"));
}

