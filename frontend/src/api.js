import axios from "axios";
import { message } from "antd";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || "/api";

const api = axios.create({
  baseURL: apiBaseUrl,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = window.localStorage.getItem("alarm_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const detail = error?.response?.data?.detail;
    if (status === 401) {
      window.localStorage.removeItem("alarm_token");
      window.localStorage.removeItem("alarm_user");
      window.dispatchEvent(new Event("alarm:auth-change"));
      message.error(detail || "登录状态已失效，请重新登录");
    } else if (detail) {
      message.error(detail);
    } else {
      message.error("网络请求失败，请稍后再试");
    }
    return Promise.reject(error);
  },
);

export default api;

