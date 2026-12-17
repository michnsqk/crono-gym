const configuredAppUrl = import.meta.env.VITE_APP_URL?.trim();

export const APP_BASE_URL = (configuredAppUrl || "https://mycronosgym.com").replace(
  /\/+$/,
  "",
);
