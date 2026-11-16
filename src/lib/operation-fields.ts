export type OperationValue = string | number | boolean | string[] | null;
export type OperationField = {
  type: "text" | "textarea" | "password" | "password_random" | "email" | "url" | "integer" | "number" | "boolean" | "select" | "multiselect" | "service";
  runtime?: string;
  label: string;
  description?: string;
  placeholder?: string;
  required?: boolean;
  default?: OperationValue;
  min_length?: number;
  max_length?: number;
  minimum?: number;
  maximum?: number;
  options?: Record<string, string>;
  password_charset?: string;
  random_length?: number;
};

export const isPasswordField = (field: OperationField) => field.type === "password" || field.type === "password_random";

export function hasOperationURL(field: OperationField, value: OperationValue | undefined) {
  return ["text", "textarea", "url"].includes(field.type) && typeof value === "string" && value.includes("{url}");
}

/** Only RPC-provided non-secret text is templated; never execute expressions. */
export function resolveOperationValue(field: OperationField, value: OperationValue | undefined, url?: string) {
  return hasOperationURL(field, value) ? url ? (value as string).replaceAll("{url}", url) : undefined : value;
}

export function resolveOperationValues(fields: Record<string, OperationField>, values: Record<string, OperationValue>, url?: string, literalFields?: ReadonlySet<string>) {
  return Object.fromEntries(Object.entries(values).flatMap(([key, value]) => {
    const resolved = fields[key] && !literalFields?.has(key) ? resolveOperationValue(fields[key], value, url) : value;
    return resolved === undefined ? [] : [[key, resolved]];
  })) as Record<string, OperationValue>;
}

/** Empty non-secret strings with defaults use those defaults when submitted. */
export function valuesWithDefaults(fields: Record<string, OperationField>, values: Record<string, OperationValue>, url?: string) {
  const resolved = { ...values };
  for (const [key, field] of Object.entries(fields)) {
    if (!isPasswordField(field) && field.default !== undefined && (resolved[key] === undefined || resolved[key] === "")) {
      const value = resolveOperationValue(field, field.default, url);
      if (value !== undefined) resolved[key] = value;
    }
  }
  return resolved;
}

/** The charset governs generation only; users can still type another password. */
export function generatePassword(field: OperationField): string {
  const charset = [...new Set(Array.from(field.password_charset ?? ""))];
  if (field.type !== "password_random" || charset.length < 2 || charset.length > 256 || charset.includes("\0")) throw new Error("This field needs a valid password charset.");
  const length = field.random_length ?? Math.min(Math.max(20, field.min_length ?? 0), field.max_length ?? 1024);
  if (!Number.isInteger(length) || length < Math.max(1, field.min_length ?? 0) || length > 1024 || field.max_length !== undefined && length > field.max_length) throw new Error("This field has unsupported password length limits.");
  // Rejection sampling avoids modulo bias when the alphabet does not divide 2^32.
  const limit = Math.floor(0x100000000 / charset.length) * charset.length;
  const output: string[] = [];
  const samples = new Uint32Array(64);
  while (output.length < length) {
    crypto.getRandomValues(samples);
    for (const sample of samples) {
      if (sample >= limit) continue;
      output.push(charset[sample % charset.length]);
      if (output.length === length) break;
    }
  }
  return output.join("");
}
