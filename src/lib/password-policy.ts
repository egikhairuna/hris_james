// Shared password strength validation policy
// Governing Rule: R-02 (no em dashes)

export const MIN_PASSWORD_LENGTH = 12;

const COMMON_PASSWORDS = new Set([
  "123456789012",
  "1234567890123",
  "password1234",
  "password12345",
  "admin1234567",
  "admin_password_123",
  "qwertyuiop12",
  "letmein12345",
  "welcome12345",
  "iloveyou1234",
  "jamesboogie123",
  "absensi12345",
]);

export function validatePasswordStrength(password: string): {
  valid: boolean;
  error?: string;
} {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`,
    };
  }

  const normalized = password.trim().toLowerCase();
  if (COMMON_PASSWORDS.has(normalized)) {
    return {
      valid: false,
      error: "Kata sandi terlalu umum. Gunakan kombinasi huruf, angka, dan simbol yang unik.",
    };
  }

  return { valid: true };
}
