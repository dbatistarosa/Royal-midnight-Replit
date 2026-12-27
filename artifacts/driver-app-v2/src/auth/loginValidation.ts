export type LoginCredentials = {
  email: string;
  password: string;
};

/** `message` is an English text; the screen shows it through tr(). */
export type LoginValidation =
  | { ok: true }
  | { ok: false; message: string };

export function normalizeLoginCredentials(credentials: LoginCredentials): LoginCredentials {
  return {
    email: credentials.email.trim().toLowerCase(),
    password: credentials.password,
  };
}

export function validateLoginCredentials(credentials: LoginCredentials): LoginValidation {
  const email = credentials.email.trim();
  const password = credentials.password.trim();

  if (!email && !password) return { ok: false, message: "Enter your email and password." };
  if (!email) return { ok: false, message: "Enter your email." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, message: "Enter a valid email." };
  }
  if (!password) return { ok: false, message: "Enter your password." };

  return { ok: true };
}
