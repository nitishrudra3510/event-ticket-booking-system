import axios from "axios";
import type { ApiErrorBody } from "../types/api";
import {
  authExpiredEvent,
  clearSession,
  readAccessToken
} from "./session-storage";

const baseURL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

export const api = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" }
});

export function isMissingApiRoute(error: unknown): boolean {
  if (!axios.isAxiosError<ApiErrorBody>(error)) return false;
  return (
    error.response?.status === 404 && !error.response.data?.error?.code
  );
}

export function getApiErrorCode(error: unknown): string | undefined {
  if (!axios.isAxiosError<ApiErrorBody>(error)) return undefined;
  return error.response?.data?.error?.code;
}

api.interceptors.request.use((config) => {
  const isPublicAuthRequest =
    config.url?.startsWith("/auth/login") ||
    config.url?.startsWith("/auth/register");
  const accessToken = isPublicAuthRequest ? null : readAccessToken();
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      axios.isAxiosError<ApiErrorBody>(error) &&
      error.response?.status === 401 &&
      !error.config?.url?.startsWith("/auth/login") &&
      !error.config?.url?.startsWith("/auth/register")
    ) {
      clearSession();
      window.dispatchEvent(new Event(authExpiredEvent));
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    const message = error.response?.data?.error?.message;
    if (message) return message;
    if (!error.response) {
      return "Unable to reach the server. Check your connection and try again.";
    }
  }
  return fallback;
}