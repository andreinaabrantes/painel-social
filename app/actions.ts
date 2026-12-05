"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { SESSION_COOKIE, expectedSessionToken, isValidSession, safeEqual } from "@/lib/session";
import { syncAll } from "@/lib/sync";

async function requireSession() {
  const store = await cookies();
  if (!(await isValidSession(store.get(SESSION_COOKIE)?.value))) redirect("/login");
}

export async function login(_prev: string | null, formData: FormData): Promise<string | null> {
  const password = String(formData.get("senha") ?? "");
  const expected = process.env.DASHBOARD_PASSWORD;
  const token = await expectedSessionToken();
  if (!expected || !token) return "Defina DASHBOARD_PASSWORD e APP_SECRET no ambiente.";
  if (!safeEqual(password, expected)) return "Senha incorreta.";

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function createProfile(formData: FormData) {
  await requireSession();
  const name = String(formData.get("nome") ?? "").trim().slice(0, 80);
  if (name) await db()`insert into profiles (name) values (${name})`;
  refresh();
}

export async function deleteProfile(formData: FormData) {
  await requireSession();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await db()`delete from profiles where id = ${id}`;
  redirect("/");
}

export async function disconnectAccount(formData: FormData) {
  await requireSession();
  const id = Number(formData.get("id"));
  if (Number.isInteger(id)) await db()`delete from accounts where id = ${id}`;
  refresh();
}

export async function syncNow() {
  await requireSession();
  await syncAll();
  refresh();
}
