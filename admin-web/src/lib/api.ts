import { supabase } from "./supabase";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

async function getAuthHeaders(isMultipart = false): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const headers: Record<string, string> = {};
  if (!isMultipart) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { isMultipart?: boolean } = {}
): Promise<T> {
  const { isMultipart = false, ...rest } = options;
  const headers = await getAuthHeaders(isMultipart);
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: {
        ...headers,
        ...(rest.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new ApiError(
      `Backend service unavailable at ${API_BASE}. Start FastAPI (uvicorn app.main:app --port 8000).`,
      503
    );
  }

  const text = await res.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { detail: text };
  }

  if (!res.ok) {
    if (res.status === 401) {
      throw new ApiError(json.detail || "Session expired. Please sign in again.", 401);
    }
    throw new ApiError(json.detail || `Request failed (${res.status})`, res.status);
  }
  return json as T;
}
