import type { Network, Service } from "@/lib/pb";
import type { Descriptor, Inspection } from "@/components/service-operations";
import type { OperationValue } from "@/lib/operation-fields";
import { generateTemplateSecrets, isDeployStep, operationProblem, resolveTemplateValue, resolveTemplateValues, stepReferences, type ServiceTemplate, type TemplateContext, type TemplateRunStep } from "@/lib/service-templates";

// Runs a service template from the browser: creates its network, services and volumes, then
// follows its steps. Every request is one the user could make by hand. See
// docs/service-templates.md for the recovery rules this file implements.

type Values = Record<string, OperationValue>;
export type Send = <T>(path: string, options: { method: string; body?: unknown; query?: Record<string, unknown> }) => Promise<T>;

interface PlannedRecord {
  id: string;
  name: string;
  /** Set before the first create request, so a lost response is looked up rather than repeated. */
  attempted?: boolean;
}
export interface PlannedVolume extends PlannedRecord {
  pool: string;
  size_mb: number;
  mount_path: string;
}
export interface PlannedService extends PlannedRecord {
  runtime: string;
  tier: string;
  type: "web" | "private" | "worker";
  volume?: PlannedVolume;
  /** The runtime's own required variables that the template leaves at their defaults. */
  defaults: Record<string, { value: string; secret: boolean }>;
  /**
   * Where a service built from code gets it, and how it starts: the repository the user chose,
   * with the runtime's start command and port. An application has none.
   */
  source?: Record<string, unknown>;
}
export interface StepState {
  status: "pending" | "running" | "done";
  /** The request key of the last action sent for this step. */
  key?: string;
  /** That action used a generated password that is now lost, so the step has to run again. */
  lost?: boolean;
}

/**
 * What survives a reload. It never holds an input, a password or a resolved value: only names,
 * IDs, request keys and the definition the run started with.
 */
export interface TemplateJournal {
  version: 1;
  id: string;
  account: string;
  namespace: string;
  name: string;
  created: number;
  template: ServiceTemplate;
  network: PlannedRecord & { ip_range: string; region: string; reused: boolean };
  services: Record<string, PlannedService>;
  steps: StepState[];
  /** A deployment may have been submitted, so nothing is removed without asking. */
  deployed: boolean;
  /** Deleting began, so this run can only be deleted further, never continued. */
  removing?: boolean;
}

const recordIdAlphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
/** A PocketBase record ID. */
export function newRecordId() {
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  return Array.from(bytes, (b) => recordIdAlphabet[b % recordIdAlphabet.length]).join("");
}

// ── Journal storage ─────────────────────────────────────────────────────────────────────────

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
const prefix = "angelbase.service-template";
const journalKey = (j: Pick<TemplateJournal, "account" | "namespace" | "id">) => `${prefix}:${j.account}:${j.namespace}:${j.id}`;
const browserStore = (): Store | undefined => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

export function saveJournal(journal: TemplateJournal, store = browserStore()) {
  try {
    store?.setItem(journalKey(journal), JSON.stringify(journal));
  } catch {
    // Without storage the run still works. It just can't continue after a reload.
  }
}
export function removeJournal(journal: TemplateJournal, store = browserStore()) {
  try {
    store?.removeItem(journalKey(journal));
  } catch {
    // Nothing to remove.
  }
}
/** This account's unfinished runs in a namespace, newest first. */
export function listJournals(account: string, namespace: string, store = browserStore()): TemplateJournal[] {
  const found: TemplateJournal[] = [];
  try {
    for (let i = 0; store && i < store.length; i++) {
      const key = store.key(i);
      if (!key?.startsWith(`${prefix}:${account}:${namespace}:`)) continue;
      try {
        const journal = JSON.parse(store.getItem(key) ?? "") as TemplateJournal;
        if (journal.version === 1 && journal.account === account && journal.namespace === namespace && journal.template?.steps?.length === journal.steps?.length) found.push(journal);
      } catch {
        // An unreadable entry is skipped.
      }
    }
  } catch {
    return [];
  }
  return found.sort((a, b) => b.created - a.created);
}

// ── Errors ──────────────────────────────────────────────────────────────────────────────────

export class TemplateRunError extends Error {
  constructor(
    message: string,
    /** Everything this run created was removed again, so there is nothing to continue. */
    readonly rolledBack = false,
    readonly service?: string,
  ) {
    super(message);
  }
}
export class TemplateStopped extends Error {}

const statusOf = (error: unknown) => (error as { status?: number })?.status ?? 0;
/** The request may or may not have been accepted, or the server can't answer right now. */
const uncertain = (error: unknown) => {
  const status = statusOf(error);
  return status === 0 || status === 429 || status >= 500;
};
function describe(error: unknown) {
  const response = (error as { response?: { message?: string; data?: Record<string, { message?: string }> } })?.response;
  const field = Object.values(response?.data ?? {}).find((v) => v?.message);
  return field?.message || response?.message || (error instanceof Error && error.message) || "The request failed.";
}

// ── The runner ──────────────────────────────────────────────────────────────────────────────

type OperationRun = { id: string; operation: string; request_key: string; status: "queued" | "running" | "succeeded" | "failed" | "unknown"; events?: { type: string; message?: string }[] | null };
type DeploymentRow = { id: string; status: string; release?: string; events?: { message: string }[] | null };
type Row = { id: string; revision: string; values: Values; actions?: Record<string, { available?: boolean; reason?: string }> };
type List<T> = { items: T[] };

export interface RunProgress {
  service?: string;
  label: string;
}
export interface RunnerOptions {
  journal: TemplateJournal;
  send: Send;
  /** Kept in memory only. Missing after a reload until the user fills them in again. */
  inputs?: Record<string, string>;
  save?: (journal: TemplateJournal) => void;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** How long one wait lasts before the run pauses and asks. */
const waitLimit = 10 * 60_000;

export class TemplateRunner {
  readonly journal: TemplateJournal;
  private readonly template: ServiceTemplate;
  private readonly send: Send;
  private inputs: Record<string, string>;
  /** Generated passwords. A key is missing once its value is lost. */
  private secrets: Record<string, string> = {};
  private readonly options: RunnerOptions;
  private signal?: AbortSignal;
  private listener?: (progress: RunProgress) => void;

  constructor(options: RunnerOptions) {
    this.options = options;
    this.journal = options.journal;
    this.template = options.journal.template;
    this.send = options.send;
    this.inputs = options.inputs ?? {};
    this.signal = options.signal;
    // Nothing has used a password yet in a new run, so every value is simply new.
    if (this.journal.steps.every((s) => s.status === "pending" && !s.key)) this.secrets = generateTemplateSecrets(this.template);
  }

  setInputs(inputs: Record<string, string>) {
    this.inputs = { ...this.inputs, ...inputs };
  }
  setSignal(signal: AbortSignal) {
    this.signal = signal;
  }
  onProgress(listener: (progress: RunProgress) => void) {
    this.listener = listener;
  }
  inputValue(key: string): string | undefined {
    return this.inputs[key];
  }

  /** The inputs the remaining steps still use. After a reload these have to be asked for again. */
  remainingInputs(): string[] {
    const used = new Set(this.template.steps.flatMap((step, i) => (this.journal.steps[i].status === "done" ? [] : stepReferences(this.template, step))));
    return Object.keys(this.template.inputs).filter((key) => used.has(`inputs.${key}`));
  }

  // Creates what's missing, follows every step, then waits for all services to be healthy.
  async run(): Promise<void> {
    try {
      await this.runAll();
    } catch (error) {
      throw this.failure(error);
    }
  }
  private async runAll() {
    await this.settle();
    await this.createResources();
    this.replaceLostSecrets();
    await this.redeployFailed();
    for (const [index, step] of this.template.steps.entries()) {
      if (this.journal.steps[index].status === "done") continue;
      if (isDeployStep(step)) await this.deploy(index, step.deploy);
      else await this.runStep(index, step);
    }
    for (const key of Object.keys(this.journal.services)) await this.waitHealthy(key);
  }

  /** After a reload, finds out how an action that was under way ended. It sends nothing new. */
  async settle(): Promise<void> {
    for (const [index, step] of this.template.steps.entries()) {
      const state = this.journal.steps[index];
      if (isDeployStep(step) || state.status !== "running" || !state.key || state.lost) continue;
      const run = await this.findRun(step.on, state.key);
      if (!run) continue;
      this.progress(step.on, step.label);
      const ended = await this.followRun(step.on, run);
      if (ended.status === "succeeded") this.update(index, { status: "done" });
    }
  }

  // ── Resources ──

  private async createResources() {
    try {
      const { network, services } = this.journal;
      if (!network.reused) {
        this.progress(undefined, "Creating the private network");
        await this.create("networks", network, { name: network.name, ip_range: network.ip_range, region: network.region });
      }
      for (const [key, service] of Object.entries(services)) {
        this.progress(key, "Creating the service");
        await this.create("services", service, { ...service.source, name: service.name, type: service.type, tier: service.tier, runtime: service.runtime, network: network.id, stay_current: true, cell_count: 1, ondemand: false });
        if (!service.volume) continue;
        const { name, pool, size_mb, mount_path } = service.volume;
        await this.create("volumes", service.volume, { name, pool, size_mb, mount_path, service: service.id });
      }
    } catch (error) {
      if (error instanceof TemplateStopped || uncertain(error) || this.journal.deployed) throw this.failure(error);
      // The server refused something before anything ran: leave nothing behind.
      const left = await this.deleteCreated().catch(() => ["some of what it created"]);
      throw new TemplateRunError(left.length ? `${describe(error)} ${left.join(", ")} couldn't be removed.` : describe(error), !left.length);
    }
  }

  private async create(collection: string, record: PlannedRecord, body: Record<string, unknown>) {
    const path = `/api/collections/${collection}/records`;
    if (record.attempted && (await this.fetchRecord(collection, record.id))) return;
    record.attempted = true;
    this.save();
    try {
      await this.request(path, { method: "POST", body: { id: record.id, namespace: this.journal.namespace, ...body } });
    } catch (error) {
      // The ID is ours alone: if the record is there, this request or an earlier copy made it.
      if (error instanceof TemplateStopped || !(await this.fetchRecord(collection, record.id))) throw error;
    }
  }

  private async fetchRecord<T = { id: string }>(collection: string, id: string): Promise<T | undefined> {
    try {
      return await this.request<T>(`/api/collections/${collection}/records/${id}`, { method: "GET" });
    } catch (error) {
      if (statusOf(error) === 404) return undefined;
      throw error;
    }
  }

  // ── Passwords ──

  /**
   * Makes a new value for every generated password lost in a reload. One whose steps all
   * finished isn't needed again. Otherwise every step that uses it runs once more, so both
   * sides of a connection end up with the same value.
   */
  private replaceLostSecrets() {
    const fresh = generateTemplateSecrets(this.template);
    for (const key of Object.keys(this.template.generate ?? {})) {
      if (this.secrets[key] !== undefined) continue;
      const users = this.template.steps.flatMap((step, i) => (stepReferences(this.template, step).includes(`generate.${key}`) ? [i] : []));
      if (users.every((i) => this.journal.steps[i].status === "done")) continue;
      this.secrets[key] = fresh[key];
      for (const i of users) if (this.journal.steps[i].status !== "pending") this.update(i, { status: "running", lost: true });
    }
  }

  private context(): TemplateContext {
    return { inputs: this.inputs, generate: this.secrets, services: this.addresses };
  }
  private addresses: TemplateContext["services"] = {};
  private async loadAddresses() {
    if (Object.keys(this.addresses).length) return;
    const found: TemplateContext["services"] = {};
    for (const [key, planned] of Object.entries(this.journal.services)) {
      const service = await this.fetchRecord<Service>("services", planned.id);
      if (!service) throw new TemplateRunError(`${planned.name} no longer exists.`, false, key);
      const host = `${service.name}.${this.journal.network.name}.internal`;
      found[key] = { host, port: service.port, endpoint: `${host}:${service.port}`, url: (service.url ?? "").replace(/\/+$/, "") };
    }
    this.addresses = found;
  }

  // ── Deployments ──

  private async deploy(index: number, key: string) {
    const service = this.journal.services[key];
    const state = this.journal.steps[index];
    this.progress(key, "Deploying");
    await this.saveVariables(key);
    // A deploy has no request key, so one that may have been sent is looked up first.
    if (state.status === "running" && (await this.latestDeployment(service.id))) return this.update(index, { status: "done" });
    this.journal.deployed = true;
    this.update(index, { status: "running" });
    await this.startDeployment(service.id);
    this.update(index, { status: "done" });
  }

  private async startDeployment(serviceId: string) {
    try {
      await this.request(`/api/services/${serviceId}/deploy`, { method: "POST", body: {} });
    } catch (error) {
      if (error instanceof TemplateStopped || !uncertain(error) || !(await this.latestDeployment(serviceId))) throw this.failure(error);
    }
  }

  /** A retry starts a failed deployment again. Nothing else would. */
  private async redeployFailed() {
    for (const [index, step] of this.template.steps.entries()) {
      if (!isDeployStep(step) || this.journal.steps[index].status !== "done") continue;
      const latest = await this.latestDeployment(this.journal.services[step.deploy].id);
      if (latest?.status !== "failed") continue;
      this.progress(step.deploy, "Deploying");
      await this.request(`/api/services/${this.journal.services[step.deploy].id}/deploy`, { method: "POST", body: {} }).catch((error) => {
        throw this.failure(error);
      });
    }
  }

  private async saveVariables(key: string) {
    const service = this.journal.services[key];
    const wanted = Object.entries({ ...service.defaults, ...this.template.services[key].env });
    if (!wanted.length) return;
    await this.loadAddresses();
    const stored = await this.request<{ vars: { key: string; immutable?: boolean }[] }>(`/api/services/${service.id}/env`, { method: "GET" });
    const locked = new Set(stored.vars.filter((v) => v.immutable).map((v) => v.key));
    // A null value keeps what's stored. An immutable variable is never replaced.
    const vars = wanted.map(([name, v]) => ({ key: name, secret: !!v.secret, stage: "run", value: locked.has(name) ? null : resolveTemplateValue(v.value, this.context()) }));
    await this.request(`/api/services/${service.id}/env`, { method: "PUT", body: { vars } });
  }

  private async latestDeployment(serviceId: string): Promise<DeploymentRow | undefined> {
    const page = await this.request<List<DeploymentRow>>("/api/collections/deployments/records", { method: "GET", query: { filter: `service = '${serviceId}'`, sort: "-created", perPage: 1, skipTotal: true } });
    return page.items[0];
  }

  /** Stops the run as soon as a service's deployment ends in failure. */
  private async checkDeployment(key: string) {
    const latest = await this.latestDeployment(this.journal.services[key].id);
    if (latest?.status === "failed") throw new TemplateRunError(latest.events?.at(-1)?.message || "The deployment failed.", false, key);
    return latest;
  }

  private async waitHealthy(key: string) {
    this.progress(key, "Starting");
    await this.poll(key, async () => (await this.checkDeployment(key))?.status === "succeeded", "It's taking longer than expected to start.");
  }

  // ── Actions ──

  private async runStep(index: number, step: TemplateRunStep) {
    const state = this.journal.steps[index];
    this.progress(step.on, step.label);
    await this.loadAddresses();
    let key: string | undefined;
    let exists = false;
    if (state.key) {
      if (!state.lost) {
        const previous = await this.findRun(step.on, state.key);
        const ended = previous && (await this.followRun(step.on, previous));
        if (ended?.status === "succeeded") return this.update(index, { status: "done" });
        if (ended?.status === "unknown" && !step.if_exists) throw this.actionFailure(step, ended);
        // Never accepted: the same key is still good, and the server takes it only once.
        if (!previous) key = state.key;
      }
      // A step that was sent before may have made its row, whatever the answer was.
      exists = !!step.if_exists && (await this.rowExists(step));
    }
    if (!exists) {
      const ended = await this.invoke(index, step, "create", key);
      if (ended.status === "succeeded") return this.update(index, { status: "done" });
      if (!step.if_exists || !(await this.rowExists(step))) throw this.actionFailure(step, ended);
    }
    const ended = await this.invoke(index, step, "update");
    if (ended.status !== "succeeded") throw this.actionFailure(step, ended);
    this.update(index, { status: "done" });
  }

  private actionFailure(step: TemplateRunStep, run: OperationRun) {
    if (run.status === "unknown") return new TemplateRunError("It isn't clear whether this finished. Open the service to check before going on.", false, step.on);
    const message = [...(run.events ?? [])].reverse().find((e) => e.type === "error" || e.type === "result")?.message;
    return new TemplateRunError(message || "This couldn't be completed.", false, step.on);
  }

  private async invoke(index: number, step: TemplateRunStep, mode: "create" | "update", key = `t${crypto.randomUUID()}`): Promise<OperationRun> {
    const serviceId = this.journal.services[step.on].id;
    const operation = mode === "update" ? step.if_exists!.run : step.run;
    const values = resolveTemplateValues(mode === "update" ? step.if_exists!.values : step.values, this.context());
    let accepted: OperationRun | undefined;
    await this.poll(step.on, async () => {
      const { descriptor } = await this.available(step, operation);
      const bound = mode === "update" ? Object.keys(descriptor.descriptor.tables?.[step.table!]?.row_actions?.[operation]?.bind ?? {}) : [];
      const problem = operationProblem(this.template, operation, descriptor.descriptor.operations[operation], mode === "update" ? step.if_exists!.values : step.values, bound);
      if (problem) throw new TemplateRunError(`This template needs an update: ${problem}`, false, step.on);
      let context: Record<string, string> | undefined;
      if (step.table) context = { table: step.table, action: operation };
      if (mode === "update") {
        const row = await this.findRow(step, descriptor);
        if (!row) throw new TemplateRunError("What this step needs is no longer there.", false, step.on);
        if (!row.actions?.[operation]?.available) throw new TemplateRunError(row.actions?.[operation]?.reason || "This can't be changed here.", false, step.on);
        context = { ...context!, row_key: row.id, row_revision: row.revision };
      }
      this.update(index, { status: "running", key, lost: false });
      try {
        accepted = await this.request<OperationRun>(`/api/services/${serviceId}/operations/${operation}/invoke`, {
          method: "POST",
          body: { ...(context ? { context } : {}), values, runtime_version: descriptor.runtime_version, descriptor_hash: descriptor.descriptor_hash, request_key: key },
        });
      } catch (error) {
        if (error instanceof TemplateStopped) throw error;
        accepted = await this.findRun(step.on, key);
        // Another action is running, or a new release changed the operations: look again.
        if (!accepted && statusOf(error) !== 409 && !uncertain(error)) throw error;
      }
      return !!accepted;
    }, "The service isn't ready for this yet.");
    return this.followRun(step.on, accepted!);
  }

  /** The deployed operations, once this one can run. It throws while it can't. */
  private async available(step: TemplateRunStep, operation: string) {
    const serviceId = this.journal.services[step.on].id;
    let found: Descriptor | undefined;
    await this.poll(step.on, async () => {
      await this.checkDeployment(step.on);
      const descriptor = await this.request<Descriptor>(`/api/services/${serviceId}/operations`, { method: "GET" });
      if (!descriptor.descriptor.operations[operation]) throw new TemplateRunError(`This template needs an update: ${operation} isn't available in this version.`, false, step.on);
      const inspection = await this.request<Inspection>(`/api/services/${serviceId}/operations/inspect`, { method: "POST", body: {} });
      const ready = inspection.status === "ready" && inspection.operations[operation]?.available === true && (!step.table || inspection.tables?.[step.table]?.available === true);
      if (ready) found = descriptor;
      return ready;
    }, "The service isn't ready for this yet.");
    return { descriptor: found! };
  }

  private async rowExists(step: TemplateRunStep) {
    const { descriptor } = await this.available(step, step.if_exists!.run);
    return !!(await this.findRow(step, descriptor));
  }

  private async findRow(step: TemplateRunStep, descriptor: Descriptor): Promise<Row | undefined> {
    const serviceId = this.journal.services[step.on].id;
    const match = Object.entries(resolveTemplateValues(step.if_exists!.match, this.context()));
    const found: Row[] = [];
    let cursor: string | undefined;
    do {
      const page: { rows: Row[]; next_cursor?: string } = await this.request(`/api/services/${serviceId}/operation-tables/${step.table}/read`, {
        method: "POST",
        body: { runtime_version: descriptor.runtime_version, descriptor_hash: descriptor.descriptor_hash, query: { limit: 50, ...(cursor ? { cursor } : {}) } },
      });
      found.push(...page.rows.filter((row) => match.every(([column, value]) => row.values[column] === value)));
      cursor = page.next_cursor;
    } while (cursor);
    if (found.length > 1) throw new TemplateRunError("More than one entry matches. Open the service to check before going on.", false, step.on);
    return found[0];
  }

  /** The server keeps the last runs with their request keys. This one is never older than that. */
  private async findRun(key: string, requestKey: string) {
    const page = await this.request<List<OperationRun>>(`/api/services/${this.journal.services[key].id}/operation-runs`, { method: "GET" });
    return page.items.find((run) => run.request_key === requestKey);
  }

  private async followRun(key: string, run: OperationRun): Promise<OperationRun> {
    let current = run;
    const active = () => current.status === "queued" || current.status === "running";
    if (active()) {
      await this.poll(key, async () => {
        current = await this.request<OperationRun>(`/api/services/${this.journal.services[key].id}/operation-runs/${run.id}`, { method: "GET" });
        return !active();
      }, "This is taking longer than expected.");
    }
    return current;
  }

  // ── Removing ──

  /** Removes what this run created and returns the names of anything left behind. */
  async deleteCreated(): Promise<string[]> {
    const { network, services } = this.journal;
    const left: string[] = [];
    this.journal.removing = true;
    this.save();
    const attempt = async (collection: string, record: PlannedRecord, inUse?: () => Promise<boolean>) => {
      if (!record.attempted) return;
      try {
        await this.poll(undefined, async () => {
          try {
            await this.request(`/api/collections/${collection}/records/${record.id}`, { method: "DELETE" });
            return true;
          } catch (error) {
            if (statusOf(error) === 404) return true;
            if (error instanceof TemplateStopped) throw error;
            // Cells are still stopping. Someone else's service won't let go, so don't wait for it.
            if (statusOf(error) === 400 && !(await inUse?.())) return false;
            throw error;
          }
        }, "It is still in use.", 3 * 60_000);
        record.attempted = false;
        this.save();
      } catch (error) {
        if (error instanceof TemplateStopped) throw error;
        left.push(record.name);
      }
    };
    for (const [key, service] of Object.entries(services)) {
      this.progress(key, "Removing");
      await attempt("services", service);
    }
    for (const [key, service] of Object.entries(services)) {
      if (!service.volume) continue;
      this.progress(key, "Removing the volume");
      await attempt("volumes", service.volume, async () => !!(await this.fetchRecord<{ service?: string }>("volumes", service.volume!.id))?.service);
    }
    if (!network.reused) {
      this.progress(undefined, "Removing the private network");
      await attempt("networks", network, async () => (await this.request<List<unknown>>("/api/collections/services/records", { method: "GET", query: { filter: `network = '${network.id}'`, perPage: 1, skipTotal: true, fields: "id" } })).items.length > 0);
    }
    return left;
  }

  // ── Helpers ──

  private progress(service: string | undefined, label: string) {
    this.listener?.({ service, label });
  }
  private save() {
    this.options.save?.(this.journal);
  }
  private update(index: number, patch: Partial<StepState>) {
    this.journal.steps[index] = { ...this.journal.steps[index], ...patch };
    this.save();
  }
  private failure(error: unknown) {
    if (error instanceof TemplateStopped || error instanceof TemplateRunError) return error;
    const offline = typeof error === "object" && error !== null && "status" in error && statusOf(error) === 0;
    return new TemplateRunError(offline ? "The connection was lost." : describe(error));
  }
  private stopped() {
    if (this.signal?.aborted) throw new TemplateStopped("Stopped.");
  }
  private async request<T>(path: string, options: { method: string; body?: unknown; query?: Record<string, unknown> }): Promise<T> {
    this.stopped();
    return this.send<T>(path, options);
  }

  /** Repeats a check, from one to ten seconds apart. Passing trouble is waited out; a refusal isn't. */
  private async poll(service: string | undefined, check: () => Promise<boolean>, slow: string, limit = waitLimit) {
    const now = this.options.now ?? Date.now;
    const sleep = this.options.sleep ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
    const deadline = now() + limit;
    for (let delay = 1000; ; delay = Math.min(10_000, delay * 1.5)) {
      this.stopped();
      try {
        if (await check()) return;
      } catch (error) {
        if (error instanceof TemplateStopped || error instanceof TemplateRunError) throw error;
        // 409 is the server's "not yet": no cell is up, or the release just changed.
        if (!uncertain(error) && statusOf(error) !== 409) throw new TemplateRunError(describe(error), false, service);
      }
      if (now() >= deadline) throw new TemplateRunError(slow, false, service);
      await sleep(delay);
    }
  }
}

/** Runs a job while no other tab does. False when one already is. */
export async function withRunLock(id: string, job: () => Promise<void>): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.locks) {
    await job();
    return true;
  }
  return navigator.locks.request(`${prefix}:${id}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return false;
    await job();
    return true;
  });
}

/** What each service is called and whether it's finished, for the progress list. */
export function serviceDone(journal: TemplateJournal, key: string) {
  return journal.template.steps.every((step, i) => (isDeployStep(step) ? step.deploy : step.on) !== key || journal.steps[i].status === "done");
}

/** A new run. The IDs of everything it will create are chosen here. */
export function newJournal(plan: {
  account: string;
  namespace: string;
  name: string;
  template: ServiceTemplate;
  /** The network to join, or where to make a new one. */
  network: { reuse: Pick<Network, "id" | "name" | "ip_range" | "region"> } | { ip_range: string; region: string };
  services: Record<string, Omit<PlannedService, "id" | "volume"> & { volume?: Omit<PlannedVolume, "id"> }>;
}): TemplateJournal {
  const network =
    "reuse" in plan.network
      ? { id: plan.network.reuse.id, name: plan.network.reuse.name, ip_range: plan.network.reuse.ip_range, region: plan.network.reuse.region, reused: true }
      : { id: newRecordId(), name: plan.name, ...plan.network, reused: false };
  return {
    version: 1,
    id: newRecordId(),
    account: plan.account,
    namespace: plan.namespace,
    name: plan.name,
    created: Date.now(),
    template: plan.template,
    network,
    services: Object.fromEntries(Object.entries(plan.services).map(([key, { volume, ...service }]) => [key, { ...service, id: newRecordId(), ...(volume ? { volume: { ...volume, id: newRecordId() } } : {}) }])),
    steps: plan.template.steps.map(() => ({ status: "pending" })),
    deployed: false,
  };
}
