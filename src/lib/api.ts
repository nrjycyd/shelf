export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public field = "",
  ) {
    super(message);
  }
}
let csrf = "";
export function setCSRF(value: string) {
  csrf = value;
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch("/api/v1" + path, {
    ...options,
    credentials: "same-origin",
    headers: {
      ...(!(options.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    let body: { message?: string; field?: string } = {};
    try {
      body = await response.json();
    } catch {}
    throw new ApiError(
      body.message || "无法连接服务，请稍后重试",
      response.status,
      body.field,
    );
  }
  return response.json() as Promise<T>;
}
export const json = (method: string, value: unknown): RequestInit => ({
  method,
  body: JSON.stringify(value),
});
export async function downloadBackup() {
  const response = await fetch("/api/v1/admin/backup", {
    method: "POST",
    credentials: "same-origin",
    headers: { "X-CSRF-Token": csrf },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(body.message || "备份失败，请重试", response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download =
    response.headers
      .get("Content-Disposition")
      ?.match(/filename="([^"]+)"/)?.[1] || "shelf-backup.db";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function uploadIcon(file: File) {
  const body = new FormData();
  body.append("file", file);
  return api<{ url: string; width: number; height: number }>("/admin/icons", {
    method: "POST",
    body,
  });
}

export async function fetchSiteIcon(url: string) {
  return api<{ url: string; width: number; height: number; source?: string }>(
    "/admin/icons/fetch",
    json("POST", { url }),
  );
}

export async function restoreBackup(file: File, password: string) {
  const body = new FormData();
  body.append("file", file);
  body.append("password", password);
  return api<{ categories: number; sites: number; icons: number }>(
    "/admin/restore",
    {
      method: "POST",
      body,
    },
  );
}
