import wordpress from "@/service-templates/wordpress.json";
import { generatePassword, isPasswordField, type OperationField, type OperationValue } from "@/lib/operation-fields";
import { SERVICE_NAME, VOLUME_NAME } from "@/lib/format";

// A service template creates several services on one private network and connects them
// (docs/service-templates.md). It is data: a fixed set of steps, and placeholders that are
// replaced once. Nothing in it is ever evaluated.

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

/** Everything wrong with a definition that can be seen without its runtimes. */
export function templateProblems(template: ServiceTemplate): string[] {
  const problems: string[] = [];
  const keys = Object.keys(template.services);
  if (template.format !== 1) problems.push("Unknown format.");
  if (keys.length < 2) problems.push("A template needs two or more services.");
  const suffixes = keys.map((key) => template.services[key].suffix ?? "");
  if (new Set(suffixes).size !== suffixes.length) problems.push("Two services would get the same name.");
  for (const [key, field] of Object.entries(template.inputs)) if (!inputTypes.includes(field.type)) problems.push(`Input ${key} has an unsupported type.`);
  for (const key of template.input_order ?? []) if (!template.inputs[key]) problems.push(`input_order names an unknown input, ${key}.`);
  for (const [key, { length }] of Object.entries(template.generate ?? {})) if (!Number.isInteger(length) || length < 16 || length > 128) problems.push(`${key} needs a length from 16 to 128.`);

  const known = (where: string, value: unknown) => {
    for (const path of placeholders(value)) {
      const [scope, key, field, ...rest] = path.split(".");
      const ok = scope === "services" ? !!template.services[key] && serviceFields.includes(field) && !rest.length : !field && (scope === "inputs" ? !!template.inputs[key] : scope === "generate" && !!template.generate?.[key]);
      if (!ok) problems.push(`${where} uses an unknown placeholder, ${path}.`);
    }
  };
  const noSecret = (where: string, value: unknown) => {
    known(where, value);
    if (isSecretReference(template, value)) problems.push(`${where} would reveal a password.`);
  };
  for (const key of keys) {
    for (const size of [template.services[key].min_memory_mb, template.services[key].recommended_memory_mb]) if (size !== undefined && (!Number.isInteger(size) || size < 1)) problems.push(`${key} needs memory sizes in whole MB.`);
    const cpu = template.services[key].recommended_cpu;
    if (cpu !== undefined && !(cpu > 0)) problems.push(`${key} needs a recommended CPU above 0.`);
    for (const [name, variable] of Object.entries(template.services[key].env ?? {})) (variable.secret ? known : noSecret)(`${key}.${name}`, variable.value);
  }
  const deployed = new Set<string>();
  for (const step of template.steps) {
    if (isDeployStep(step)) {
      if (!template.services[step.deploy]) problems.push(`A step deploys an unknown service, ${step.deploy}.`);
      if (deployed.has(step.deploy)) problems.push(`${step.deploy} is deployed twice.`);
      deployed.add(step.deploy);
      continue;
    }
    if (!deployed.has(step.on)) problems.push(`${step.run} runs before ${step.on} is deployed.`);
    noSecret(`${step.run}'s label`, step.label);
    for (const value of stepValues(step)) known(step.run, value);
    if (step.if_exists) {
      if (!step.table) problems.push(`${step.run} needs a table to use if_exists.`);
      if (!Object.keys(step.if_exists.match).length) problems.push(`${step.run} needs something to match.`);
      for (const value of Object.values(step.if_exists.match)) noSecret(`${step.run}'s match`, value);
    }
  }
  for (const key of keys) if (!deployed.has(key)) problems.push(`${key} is never deployed.`);
  if (template.open) {
    if (!template.services[template.open.service]) problems.push("open names an unknown service.");
    if (!/^\/(?!\/)[^\\\s]*$/.test(template.open.path)) problems.push("open needs a path on the service.");
    noSecret("open", template.open.path + template.open.label);
  }
  return problems;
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

export const inputOrder = (template: ServiceTemplate) => template.input_order ?? Object.keys(template.inputs);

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

/** The templates the console ships with. A broken one is left out. */
export const serviceTemplates = ([wordpress] as unknown as ServiceTemplate[]).filter((template) => !templateProblems(template).length);
