const AUTH_KEY = "vy_admin_authed";
const PASSWORD_KEY = "vy_admin_pwd";

export function getStoredAdminPassword(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(PASSWORD_KEY) ?? "";
}

export function saveAdminSession(password: string): void {
  window.sessionStorage.setItem(AUTH_KEY, "1");
  window.sessionStorage.setItem(PASSWORD_KEY, password);
}

export function clearAdminSession(): void {
  window.sessionStorage.removeItem(AUTH_KEY);
  window.sessionStorage.removeItem(PASSWORD_KEY);
}

export async function validateAdminPassword(password: string): Promise<{ ok: boolean; status: number }> {
  try {
    const response = await fetch("/api/admin/auth", {
      method: "POST",
      headers: { "x-admin-password": password },
    });
    return { ok: response.ok, status: response.status };
  } catch {
    return { ok: false, status: 0 };
  }
}