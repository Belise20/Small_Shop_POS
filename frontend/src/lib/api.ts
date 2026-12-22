"use client";

import { getSupabase } from "@/lib/supabase";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL?.trim() ||
  "https://small-shop-pos-aevn.onrender.com"
).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!API_URL) throw new ApiError("The API URL is not configured. Set NEXT_PUBLIC_API_URL in the frontend environment.", 0);
  const supabase = getSupabase();
  if (!supabase) throw new ApiError("Supabase authentication is not configured.", 0);
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new ApiError(error.message, 401);
  const session = data.session;
  if (!session) throw new ApiError("Your session has expired. Please sign in again.", 401);

  const response = await fetch(`${API_URL}/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.access_token}`,
      ...options.headers,
    },
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = body?.error ?? body?.detail ?? Object.values(body ?? {}).flat().join(" ") ?? "Request failed.";
    throw new ApiError(String(message), response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export type Product = { id: number; name: string; price: string; stock: number; created_at: string };
export type SaleItem = { product_id: number; name: string; qty: number; unit_price: string; subtotal: string };
export type Sale = { id: number; total: string; cashier_id: string; created_at: string; items: SaleItem[] };
export type Analytics = {
  today: { date: string; total: string; count: number };
  daily_sales: { date: string; total: string; count: number }[];
  low_stock_threshold: number;
  low_stock_items: Product[];
};
