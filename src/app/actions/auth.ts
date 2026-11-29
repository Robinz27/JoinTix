"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { user } from "@/db/schema";
import { actorById, audit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { safeNext } from "@/lib/session";
import { formText } from "@/lib/form";
import { blockedIp, clientIp, hitByIp, rateLimiter } from "@/lib/rate-limit";

// These call auth.api directly, which Better Auth's own rate limit (on /api/auth/*) never sees, so they count here.
// Signing in counts only wrong tries: a typo or two never locks anyone out, guessing a password does
const QUARTER_HOUR = 15 * 60_000;
const failedByEmail = rateLimiter({ name: "login-email", windowMs: QUARTER_HOUR, max: 8 });
const failedByIp = rateLimiter({ name: "login-ip", windowMs: QUARTER_HOUR, max: 30 });
// Each reset request sends an email: a few per address, so the form can't flood someone's inbox
const resetsByEmail = rateLimiter({ name: "reset-email", windowMs: QUARTER_HOUR, max: 3 });
const resetsByIp = rateLimiter({ name: "reset-ip", windowMs: QUARTER_HOUR, max: 10 });
const signupsByIp = rateLimiter({ name: "signup-ip", windowMs: 60 * 60_000, max: 10 });

export type LoginState = { error?: string; email?: string };
export type SignupState = { error?: string; name?: string; email?: string; phone?: string };
export type ForgotState = { error?: string; sentTo?: string };
export type ResetState = { error?: string };

// Better Auth's error codes, in words a visitor can act on
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
  USER_ALREADY_EXISTS: "อีเมลนี้มีบัญชีอยู่แล้ว ลองเข้าสู่ระบบแทน",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "อีเมลนี้มีบัญชีอยู่แล้ว ลองเข้าสู่ระบบแทน",
  INVALID_EMAIL: "รูปแบบอีเมลไม่ถูกต้อง",
  PASSWORD_TOO_SHORT: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร",
  PASSWORD_TOO_LONG: "รหัสผ่านยาวเกินไป",
  INVALID_TOKEN: "ลิงก์รีเซ็ตรหัสผ่านนี้หมดอายุหรือถูกใช้ไปแล้ว ขอลิงก์ใหม่อีกครั้ง",
};

function messageFor(error: unknown) {
  if (error instanceof APIError) {
    const code = (error.body as { code?: string } | undefined)?.code;
    if (code && MESSAGES[code]) return MESSAGES[code];
    if (error.status === "TOO_MANY_REQUESTS") return "ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่";
  }
  console.error("[auth]", error);
  return "ระบบขัดข้อง ลองใหม่อีกครั้ง";
}


export async function signIn(_: LoginState, form: FormData): Promise<LoginState> {
  const email = formText(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "กรอกอีเมลและรหัสผ่าน", email };
  const h = await headers();
  const ip = clientIp(h);

  /** Who was tried, never the password typed */
  const logFailure = async (reason: string) => {
    const [known] = await getDb().select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
    await audit({
      action: "auth.login_failed",
      actor: known ? await actorById(known.id) : null,
      target: { type: "user", id: known?.id ?? "", label: email },
      subjectUserId: known?.id,
      details: { email, reason, accountExists: Boolean(known) },
    });
  };

  if ((await failedByEmail.blocked(email)) || (await blockedIp(failedByIp, ip))) {
    await logFailure("RATE_LIMITED");
    return { error: "ใส่รหัสผ่านผิดหลายครั้งเกินไป รอ 15 นาทีแล้วลองใหม่ หรือกด “ลืมรหัสผ่าน”", email };
  }

  try {
    await auth.api.signInEmail({ body: { email, password, rememberMe: form.get("remember") === "on" }, headers: h });
  } catch (error) {
    await failedByEmail.hit(email);
    await hitByIp(failedByIp, ip);
    await logFailure(error instanceof APIError ? ((error.body as { code?: string } | undefined)?.code ?? String(error.status)) : "ERROR");
    return { error: messageFor(error), email };
  }
  await failedByEmail.reset(email);
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: SignupState, form: FormData): Promise<SignupState> {
  const name = formText(form, "name");
  const email = formText(form, "email").toLowerCase();
  // Dashes and spaces are fine to type; the number is kept as digits only
  const phone = formText(form, "phone").replace(/[\s-]/g, "");
  const password = String(form.get("password") ?? "");
  const back = { name, email, phone };

  if (name.length < 2) return { ...back, error: "กรอกชื่อ-นามสกุลอย่างน้อย 2 ตัวอักษร" };
  if (!/^0\d{8,9}$/.test(phone)) return { ...back, error: "เบอร์โทรต้องเป็นตัวเลข 9–10 หลัก ขึ้นต้นด้วย 0" };
  if (password.length < 8) return { ...back, error: MESSAGES.PASSWORD_TOO_SHORT };
  if (password !== String(form.get("confirm") ?? "")) return { ...back, error: "รหัสผ่านทั้งสองช่องไม่ตรงกัน" };
  const h = await headers();
  if (await hitByIp(signupsByIp, clientIp(h))) return { ...back, error: "สมัครจากเครื่องนี้บ่อยเกินไป รอสักครู่แล้วลองใหม่" };

  try {
    await auth.api.signUpEmail({ body: { name, email, password, phone }, headers: h });
  } catch (error) {
    return { ...back, error: messageFor(error) };
  }
  redirect(safeNext(form.get("next")));
}

/**
 * ลืมรหัสผ่าน: asks Better Auth to email a reset link. The answer is the same whether or not the address
 * has an account, so the form can't be used to find out who has one.
 */
export async function requestPasswordReset(_: ForgotState, form: FormData): Promise<ForgotState> {
  const email = formText(form, "email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: MESSAGES.INVALID_EMAIL };
  const h = await headers();
  if (await hitByIp(resetsByIp, clientIp(h))) return { error: "ขอลิงก์บ่อยเกินไป รอสักครู่แล้วลองใหม่" };
  // Too many for this address: the same answer as always (it mustn't tell whether the address has an account), just no
  // more mail. The links already sent still work
  if (await resetsByEmail.hit(email)) return { sentTo: email };

  try {
    // The emailed link checks the token, then lands on /reset-password?token=… (or ?error=INVALID_TOKEN)
    await auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" }, headers: h });
  } catch (error) {
    return { error: messageFor(error) };
  }
  return { sentTo: email };
}

export async function resetPassword(_: ResetState, form: FormData): Promise<ResetState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  if (!token) return { error: MESSAGES.INVALID_TOKEN };
  if (password.length < 8) return { error: MESSAGES.PASSWORD_TOO_SHORT };
  if (password !== String(form.get("confirm") ?? "")) return { error: "รหัสผ่านทั้งสองช่องไม่ตรงกัน" };

  // Whose link it is, read before it's used up: the log names the account, never the token
  const ctx = await auth.$context;
  const userId = (await ctx.internalAdapter.findVerificationValue(`reset-password:${token}`).catch(() => null))?.value ?? null;
  try {
    await auth.api.resetPassword({ body: { newPassword: password, token }, headers: await headers() });
  } catch (error) {
    return { error: messageFor(error) };
  }
  if (userId) {
    const actor = await actorById(userId);
    await audit({ action: "auth.password_reset", actor, target: { type: "user", id: userId, label: actor?.email ?? "" }, subjectUserId: userId, details: { allDevicesSignedOut: true } });
  }
  redirect("/login?reset=1");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}
