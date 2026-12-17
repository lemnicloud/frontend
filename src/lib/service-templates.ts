import { generatePassword, isPasswordField, type OperationField, type OperationValue } from "@/lib/operation-fields";
import { SERVICE_NAME, VOLUME_NAME } from "@/lib/format";

// A service template creates several services on one private network and connects them
// (docs/service-templates.md). It is data: a fixed set of steps, and placeholders that are
// replaced once. Nothing in it is ever evaluated.
//
// Definitions come from the backend, which makes the same checks when one is saved
// (internal/platform/service_templates.go). Both run the cases in its testdata.

type Values = Record<string, OperationValue>;

export interface TemplateService {
  /** The runtime's record name, such as `mariadb`. */
  runtime: string;
  label?: string;
  /** Added to the name the user picks: `db` makes `blog-db`. One service has none. */
  suffix?: string;
  volume?: boolean;
  volume_mb?: number;
  min_memory_mb?: number;
  /** Where the tier starts. Unlike the minimum, a smaller one can still be picked. */
  recommended_cpu?: number;
  recommended_memory_mb?: number;
  env?: Record<string, { value: string; secret?: boolean }>;
}
export interface TemplateDeployStep {
  deploy: string;
}
export interface TemplateRunStep {
  run: string;
  on: string;
  /** The table a table action belongs to. */
  table?: string;
  label: string;
  values: Values;
  /** What to run instead when the row this step would create is already there. */
  if_exists?: { match: Record<string, string>; run: string; values: Values };
}
export type TemplateStep = TemplateDeployStep | TemplateRunStep;
export interface ServiceTemplate {
  format: 1;
  name: string;
  title: string;
  description: string;
  inputs: Record<string, OperationField>;
  input_order?: string[];
  generate?: Record<string, { length: number }>;
  services: Record<string, TemplateService>;
  /** How services are listed. The order of `services` itself is lost in the database. */
  service_order?: string[];
  steps: TemplateStep[];
  open?: { service: string; path: string; label: string };
}

export const isDeployStep = (step: TemplateStep): step is TemplateDeployStep => "deploy" in step;

/** What placeholders can refer to. */
export interface TemplateContext {
  inputs: Record<string, string>;
  generate: Record<string, string>;
  services: Record<string, { host: string; port: number; endpoint: string; url: string }>;
}

const PLACEHOLDER = /\$\{([^}]*)\}/g;
const serviceFields = ["host", "port", "endpoint", "url"];
const inputTypes = ["text", "textarea", "email", "url", "password", "password_random"];
const KEY = /^[a-z][a-z0-9_]{0,63}$/; // A dot would split a placeholder.
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
// ASCII letters and digits only, so a generated value is safe inside a connection URL.
const generatedCharset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** The placeholders in a value, such as `generate.db_password`. */
export function placeholders(value: unknown): string[] {
  return typeof value === "string" ? [...value.matchAll(PLACEHOLDER)].map((m) => m[1]) : [];
}

/** Replaces each placeholder once. A replaced value is never read again for placeholders. */
export function resolveTemplateValue<T extends OperationValue>(value: T, context: TemplateContext): T {
  if (typeof value !== "string") return value;
  return value.replace(PLACEHOLDER, (_, path: string) => {
    const [scope, key, field] = path.split(".");
    const found = scope === "services" ? (context.services[key] as Record<string, string | number> | undefined)?.[field] : scope === "inputs" || scope === "generate" ? context[scope][key] : undefined;
    if (found === undefined || (found === "" && scope !== "inputs")) throw new Error(`This template needs a value for ${path}.`);
    return String(found);
  }) as T;
}

export function resolveTemplateValues(values: Values, context: TemplateContext): Values {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, resolveTemplateValue(value, context)]));
}

/** Whether a value carries a generated password or a password the user chose. */
export function isSecretReference(template: ServiceTemplate, value: unknown) {
  return placeholders(value).some((path) => {
    const [scope, key] = path.split(".");
    return scope === "generate" || (scope === "inputs" && !!template.inputs[key] && isPasswordField(template.inputs[key]));
  });
}

/** The values a step sends, in both of its forms. */
export function stepValues(step: TemplateStep): OperationValue[] {
  return isDeployStep(step) ? [] : [...Object.values(step.values), ...Object.values(step.if_exists?.values ?? {})];
}

/** The placeholders a step needs. A deploy needs those in its service's variables. */
export function stepReferences(template: ServiceTemplate, step: TemplateStep): string[] {
  const values = isDeployStep(step) ? Object.values(template.services[step.deploy]?.env ?? {}).map((v) => v.value) : stepValues(step);
  return values.flatMap(placeholders);
}

/** Whether an order, when given, lists every key once. */
const completeOrder = (order: string[] | undefined, items: object) => !order?.length || [...order].sort().join("\n") === Object.keys(items).sort().join("\n");

/** Why an input can't be shown or filled in, or "". */
function inputFieldProblem(key: string, field: OperationField): string {
  if (!inputTypes.includes(field?.type)) return `Input ${key} has an unsupported type.`;
  const texts = [field.description, field.placeholder, field.default];
  let ok = typeof field.label === "string" && !!field.label && texts.every((text) => text === undefined || typeof text === "string") && !(isPasswordField(field) && field.default !== undefined);
  if (ok && field.type === "password_random") {
    try { generatePassword(field); } catch { ok = false; }
  }
  return ok ? "" : `Input ${key} isn't a valid field.`;
}

/** Everything wrong with a definition that can be seen without its runtimes. */
export function templateProblems(template: ServiceTemplate): string[] {
  const problems: string[] = [];
  const keys = Object.keys(template.services);
  if (template.format !== 1) problems.push("Unknown format.");
  if (![template.name, template.title, template.description].every((text) => typeof text === "string" && text)) problems.push("A template needs a name, title and description.");
  if (keys.length < 2) problems.push("A template needs two or more services.");
  for (const key of [...keys, ...Object.keys(template.inputs), ...Object.keys(template.generate ?? {})]) if (!KEY.test(key)) problems.push(`${key} isn't a valid key.`);
  const suffixes = keys.map((key) => template.services[key].suffix ?? "");
  if (new Set(suffixes).size !== suffixes.length) problems.push("Two services would get the same name.");
  for (const [key, field] of Object.entries(template.inputs)) {
    const problem = inputFieldProblem(key, field);
    if (problem) problems.push(problem);
  }
  if (!completeOrder(template.input_order, template.inputs)) problems.push("input_order must list every input once.");
  if (!completeOrder(template.service_order, template.services)) problems.push("service_order must list every service once.");
  for (const [key, { length }] of Object.entries(template.generate ?? {})) if (!Number.isInteger(length) || length < 16 || length > 128) problems.push(`${key} needs a length from 16 to 128.`);

  const known = (where: string, value: unknown) => {
    for (const path of placeholders(value)) {
      const [scope, key, field, ...rest] = path.split(".");
      const ok = scope === "services" ? !!template.services[key] && serviceFields.includes(field) && !rest.length : field === undefined && (scope === "inputs" ? !!template.inputs[key] : scope === "generate" && !!template.generate?.[key]);
      if (!ok) problems.push(`${where} uses an unknown placeholder, ${path}.`);
    }
  };
  const noSecret = (where: string, value: unknown) => {
    known(where, value);
    if (isSecretReference(template, value)) problems.push(`${where} would reveal a password.`);
  };
  for (const key of keys) {
    const service = template.services[key];
    if (typeof service.runtime !== "string" || !LABEL.test(service.runtime)) problems.push(`${key} needs a runtime.`);
    if (service.suffix && !LABEL.test(service.suffix)) problems.push(`${key} has an invalid suffix.`);
    if (service.label !== undefined && typeof service.label !== "string") problems.push(`${key} has an invalid label.`);
    for (const size of [service.min_memory_mb, service.recommended_memory_mb, service.volume_mb]) if (size !== undefined && (!Number.isInteger(size) || size < 1)) problems.push(`${key} needs sizes in whole MB.`);
    if (service.recommended_cpu !== undefined && !(service.recommended_cpu > 0)) problems.push(`${key} needs a recommended CPU above 0.`);
    for (const [name, variable] of Object.entries(service.env ?? {})) {
      if (!ENV_NAME.test(name)) problems.push(`${key} has an invalid variable name, ${name}.`);
      (variable.secret ? known : noSecret)(`${key}.${name}`, variable.value);
    }
  }
  const deployed = new Set<string>();
  for (const step of template.steps) {
    const { deploy, run } = step as Partial<TemplateDeployStep & TemplateRunStep>;
    if (!deploy === !run) {
      problems.push("A step must either deploy or run.");
      continue;
    }
    if (isDeployStep(step)) {
      if (!template.services[step.deploy]) problems.push(`A step deploys an unknown service, ${step.deploy}.`);
      if (deployed.has(step.deploy)) problems.push(`${step.deploy} is deployed twice.`);
      deployed.add(step.deploy);
      continue;
    }
    if (!deployed.has(step.on)) problems.push(`${step.run} runs before ${step.on} is deployed.`);
    if (typeof step.label !== "string" || !step.label) problems.push(`${step.run} needs a label.`);
    noSecret(`${step.run}'s label`, step.label);
    if (!step.values || (step.if_exists && !step.if_exists.values)) {
      problems.push(`${step.run} needs values, which can be empty.`);
      continue;
    }
    for (const value of stepValues(step)) known(step.run, value);
    if (step.if_exists) {
      if (!step.table) problems.push(`${step.run} needs a table to use if_exists.`);
      if (!step.if_exists.run) problems.push(`${step.run} needs something to run in if_exists.`);
      if (!Object.keys(step.if_exists.match).length) problems.push(`${step.run} needs something to match.`);
      for (const value of Object.values(step.if_exists.match)) noSecret(`${step.run}'s match`, value);
    }
  }
  for (const key of keys) if (!deployed.has(key)) problems.push(`${key} is never deployed.`);
  if (template.open) {
    if (!template.services[template.open.service]) problems.push("open names an unknown service.");
    if (!/^\/([^/\\\s][^\\\s]*)?$/.test(template.open.path)) problems.push("open needs a path on the service.");
    if (typeof template.open.label !== "string" || !template.open.label) problems.push("open needs a label.");
    noSecret("open", template.open.path + template.open.label);
  }
  return problems;
}

/**
 * The definitions this console can run. One it doesn't understand is left out and hides nothing
 * else: an open tab can be older than the definitions it receives.
 */
export function usableTemplates(items: unknown): ServiceTemplate[] {
  return (Array.isArray(items) ? items : []).filter((item) => {
    try {
      return !templateProblems(item).length;
    } catch {
      return false; // Parts are missing.
    }
  });
}

type OperationShape = { type?: string; fields?: Record<string, OperationField> };

/**
 * Why a deployed runtime's operation can't take these values, or "". Passwords go to password
 * fields only, and a field that offers generation is never left for the user to fill in.
 */
export function operationProblem(template: ServiceTemplate, key: string, operation: OperationShape | undefined, values: Values, bound: string[] = []): string {
  if (!operation || operation.type === "message") return `${key} isn't available in this version.`;
  const fields = operation.fields ?? {};
  for (const [name, value] of Object.entries(values)) {
    const field = fields[name];
    if (!field || bound.includes(name)) return `${key} doesn't take ${name}.`;
    if (isSecretReference(template, value) && !isPasswordField(field)) return `${key} would show a password in ${name}.`;
    if (field.type === "password_random" && !isSecretReference(template, value)) return `${key} needs a generated ${name}.`;
  }
  for (const [name, field] of Object.entries(fields)) {
    if (field.required && field.default === undefined && !(name in values) && !bound.includes(name)) return `${key} needs ${name}.`;
  }
  return "";
}

/** A new value for each generated password, and for each input that offers generation. */
export function generateTemplateSecrets(template: ServiceTemplate) {
  return Object.fromEntries(
    Object.entries(template.generate ?? {}).map(([key, { length }]) => [key, generatePassword({ type: "password_random", label: key, random_length: length, password_charset: generatedCharset })]),
  );
}
export function initialInputs(template: ServiceTemplate) {
  return Object.fromEntries(
    Object.entries(template.inputs).map(([key, field]) => [key, field.type === "password_random" ? generatePassword(field) : typeof field.default === "string" ? field.default : ""]),
  );
}

const ordered = (order: string[] | undefined, items: object) => (order?.length ? order : Object.keys(items));
export const inputOrder = (template: ServiceTemplate) => ordered(template.input_order, template.inputs);
export const serviceOrder = (template: ServiceTemplate) => ordered(template.service_order, template.services);

/** What an input still needs, or "". The server checks it again. */
export function inputProblem(field: OperationField, value: string): string {
  const text = isPasswordField(field) ? value : value.trim();
  if (!text) return field.required ? `Enter the ${field.label.toLowerCase()}.` : "";
  if (field.min_length !== undefined && text.length < field.min_length) return `${field.label} needs at least ${field.min_length} characters.`;
  if (field.max_length !== undefined && text.length > field.max_length) return `${field.label} can have up to ${field.max_length} characters.`;
  if (isPasswordField(field) && (text !== text.trim() || /[\0\r\n]/.test(text))) return `${field.label} can't start or end with a space.`;
  if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) return `Enter a valid ${field.label.toLowerCase()}.`;
  if (field.type === "url" && !URL.canParse(text)) return `Enter a valid ${field.label.toLowerCase()}.`;
  return "";
}

/** `blog` and `blog-db`, with volumes `blog-data` and `blog-db-data`. */
export const templateServiceName = (base: string, service: TemplateService) => (service.suffix ? `${base}-${service.suffix}` : base);
export const templateVolumeName = (serviceName: string) => `${serviceName}-data`;

/** Why these names can't be used, or "". */
export function templateNameProblem(template: ServiceTemplate, base: string, taken: { services: string[]; volumes: string[]; networks: string[] }, newNetwork: boolean): string {
  if (!base) return "Enter a name.";
  for (const service of Object.values(template.services)) {
    const name = templateServiceName(base, service);
    if (!SERVICE_NAME.test(name)) return base.length < 3 ? "Use at least 3 characters for the name." : "Choose a valid, shorter name.";
    if (taken.services.includes(name)) return `A service named ${name} already exists.`;
    if (!service.volume) continue;
    const volume = templateVolumeName(name);
    if (!VOLUME_NAME.test(volume)) return "Choose a shorter name.";
    if (taken.volumes.includes(volume)) return `A volume named ${volume} already exists.`;
  }
  if (newNetwork && taken.networks.includes(base)) return `A network named ${base} already exists.`;
  return "";
}
