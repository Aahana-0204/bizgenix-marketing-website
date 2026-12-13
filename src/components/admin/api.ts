export async function adminApi<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`/api/admin/${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(
      `${data.error || "Request failed."}${data.code ? ` [${data.code}]` : ""}`,
    );
  }
  return data;
}
export const ist = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
export function istInput(value: string) {
  return new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16);
}
export function fromIstInput(value: string) {
  return new Date(`${value}:00+05:30`).toISOString();
}
