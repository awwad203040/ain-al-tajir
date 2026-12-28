import * as ReactNative from "react-native";

export const APP_DEEP_LINK_SCHEME = "ainaltajir";
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || "";

/**
 * Resolve the API base URL.
 * - Uses EXPO_PUBLIC_API_BASE_URL when configured (required for standalone mobile apps).
 * - On web in local development, supports relative URLs or deriving port 3000 from 8081.
 */
export function getApiBaseUrl(): string {
  if (API_BASE_URL) {
    return API_BASE_URL.replace(/\/$/, "");
  }

  if (ReactNative.Platform.OS === "web" && typeof window !== "undefined" && window.location) {
    const { protocol, hostname, port } = window.location;
    if (port === "8081" && (hostname === "localhost" || hostname === "127.0.0.1")) {
      return `${protocol}//${hostname}:3000`;
    }
    const apiHostname = hostname.replace(/^8081-/, "3000-");
    if (apiHostname !== hostname) {
      return `${protocol}//${apiHostname}`;
    }
  }

  return "";
}

export const SESSION_TOKEN_KEY = "ain_altajir_session_token";
export const USER_INFO_KEY = "ain_altajir_user_info";
