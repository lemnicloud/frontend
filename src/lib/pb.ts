import PocketBase, { type RecordModel, type SendOptions } from "pocketbase";

// The console is served by the backend, so the API is same-origin.
export const pb = new PocketBase(window.location.origin);
pb.autoCancellation(false);

export function namespaceWriteErrorMessage(status: number, message?: string) {
  if (status !== 404) return message;
  const text = typeof message === "string" ? message.trim() : "";
  if (!text || /^(?:(?:(?:namespace|service|volume) )?not found|the requested resource wasn['’]t found)\.?$/i.test(text)) {
    return "Permission denied or resource not found.";
  }
  return message;
}

pb.afterSend = (response, data, options?: SendOptions) => {
  if (response.status !== 404 || !/^(POST|PUT|PATCH|DELETE)$/i.test(options?.method ?? "")) return data;

  const path = new URL(response.url, pb.baseURL).pathname;
  const namespaceAPI = /^\/api\/(?:namespaces|services|volumes)\/[^/]+\//.test(path);
  const namespaceRecords = /^\/api\/collections\/(?:namespaces|namespace_members|services|networks|volumes)\/records(?:\/|$)/.test(path);
  const readOnlyPost = /\/(?:operations\/inspect|(?:operations|operation-tables)\/[^/]+\/read|scheduled-jobs\/preview|files\/download)$/.test(path);
  if ((!namespaceAPI && !namespaceRecords) || readOnlyPost) return data;

  return { ...data, message: namespaceWriteErrorMessage(response.status, data?.message) };
};

export interface Namespace extends RecordModel {
  slug: string;
  kind: "personal" | "shared" | "system";
  personal_for: string;
  readers?: string[];
  writers?: string[];
  /** The personal namespace owner’s picture URL, supplied by the API. */
  avatar_url?: string;
  admins: string[];
  /** Shared namespaces only. A personal namespace shows its user's picture. */
  avatar: string;
  /** Non-expiring balance, in billionths of a dollar. */
  credits: number;
  /** Remaining free credit for the current month, in the same units. */
  allowance_credit?: number;
}

export function availableCredits(namespace?: Pick<Namespace, "credits" | "allowance_credit">) {
  return (namespace?.credits ?? 0) + (namespace?.allowance_credit ?? 0);
}

export interface Account extends RecordModel {
  email: string;
  name: string;
  handle: string;
  avatar: string;
  /** The time zone monitoring opens in. Empty means UTC. */
  timezone?: string;
  /** Confirming the verification email sets this. An operator can set it false to disable the account. */
  approved: boolean;
  /** Operator-managed access to every namespace without membership. */
  superadmin: boolean;
  /** A gift card typed at sign-up, applied when the email is confirmed. */
  pending_code?: string;
}

export interface CustomDomain extends RecordModel {
  namespace: string;
  /** The service that owns it, or "" for a page domain. */
  service: string;
  /** The page that owns it, or "" for a service domain. */
  page?: string;
  hostname: string;
  /** A root domain, like example.com: pointed here with a flattened CNAME and verified with TXT. */
  apex: boolean;
  verified_target: string;
  verified_at: string;
  last_checked_at: string;
  dns_failed_since: string;
  https_checked_at: string;
  status: "pending" | "configuring" | "ready" | "attention";
  last_error: string;
  verification_method: "cname" | "txt";
  verification_token: string;
  certificate_mode: "automatic" | "uploaded";
  certificate_issuer: string;
  certificate_names: string[] | null;
  certificate_expires_at: string;
  redirect_default: boolean;
}

export interface AdditionalPort { slot: number; port: number; label?: string }

export interface Service extends RecordModel {
  namespace: string;
  name: string;
  type: "web" | "private" | "worker";
  repo_url: string;
  /** The Git secret a checkout signs in with, if any. */
  git_secret: string;
  /** "github" uses the App connection; empty or "git" is a plain Git URL. */
  git_provider?: "git" | "github" | "";
  git_installation?: string;
  git_repo_id?: string;
  git_repo?: string;
  git_default_branch?: string;
  /** Deploy on every push to ref. */
  auto_deploy?: boolean;
  ref: string;
  source_filename: string;
  source_code: string;
  root_dir: string;
  build_script: string;
  /** Publish one file instead of the whole source tree. */
  compiled?: boolean;
  /** Path of that file, relative to the working directory. */
  target_binary?: string;
  runtime: string;
  stay_current: boolean;
  entrypoint: string;
  port: number;
  additional_ports?: AdditionalPort[] | null;
  tier: string;
  cell_count: number;
  ondemand?: boolean;
  waking_since?: string;
  desired_state: "running" | "stopped";
  release: string;
  env_version: number;
  network: string;
  edge_configs?: string[];
  /** Set on a branch: the service whose repository it deploys another branch of. */
  parent?: string;
  /** When the service's Git branch was found gone from its repository, if it is. */
  ref_missing_since?: string;
  /** The last reason a runner could not reset this family's Git store. */
  git_reset_error?: string;
  /** The full https URL of a web service, empty for other types. */
  url?: string;
  /** The name of the region the service's tier runs in. */
  region_name?: string;
  expand?: { release?: Release };
}

/** An operator-owned traffic profile. Legacy payloads are not executable. */
export interface EdgeConfig extends RecordModel {
  name: string;
  description: string;
  /** A Lucide icon name, like "shield-check". */
  icon: string;
  default_enabled: boolean;
  hidden: boolean;
  config: unknown;
}

/** Persistent storage a namespace owns, attached to at most one service at a path under /srv. */
export interface Volume extends RecordModel {
  namespace: string;
  name: string;
  pool: string;
  size_mb: number;
  service: string;
  mount_path: string;
  desired_state: "present" | "deleted";
  status: "pending" | "ready" | "failed";
  used_bytes: number;
  snapshot_used_bytes?: number;
  live_used_bytes?: number;
  /** Uncompressed live data, without snapshots. What an export would archive now. */
  logical_bytes?: number;
  restore_snapshot?: string;
  last_error: string;
  /** S3 bucket access. Off until a writer turns it on. */
  s3?: boolean;
  /** Anonymous HeadObject and GetObject, only while s3 is on. */
  public?: boolean;
  /** A branch's volume made as a copy of this volume's files. */
  copy_from?: string;
  /** The region of the volume's pool. */
  region?: string;
  region_name?: string;
  /** The region's S3 parent domain, or "" when S3 is off there. */
  s3_domain?: string;
}

/** A private network in a namespace: its services reach each other by name. */
export interface Network extends RecordModel {
  namespace: string;
  name: string;
  ip_range: string;
  /** The region the network is in, fixed once created. Empty on a network made before regions. */
  region: string;
  region_name?: string;
}

/** A page's serving status, computed when the record is returned. */
export type PageStatus = "ready" | "disabled" | "needs_direct_s3" | "unconfigured" | "volume_unavailable" | "volume_wrong_region" | "volume_in_use" | "needs_s3" | "needs_public" | "namespace_restricted";

/** A static site served from a public S3 volume. */
export interface Page extends RecordModel {
  namespace: string;
  /** DNS label, fixed once created. */
  name: string;
  /** The region whose pages domain the page lives in, fixed once created. */
  region: string;
  /** The connected volume, or "". */
  volume: string;
  spa: boolean;
  enabled: boolean;
  /** The folder in the volume the page serves, without slashes at either end. Empty is the top level. */
  root: string;
  host: string;
  url: string;
  region_name: string;
  volume_name: string;
  status: PageStatus;
  status_reason: string;
}

// A cell is the smallest unit of deployment: one running copy of one release of a service.
export interface Cell extends RecordModel {
  service: string;
  release: string;
  slot: number;
  desired_state: string;
  actual_state: string;
  ip: string;
  ready_at: string;
  restarts: number;
  last_exit_reason: string;
  network: string;
  network_address: string;
  expand?: { release?: Release };
}

/** A path on a service's addresses, sent to another service in its namespace. */
export interface ServiceRoute extends RecordModel {
  service: string;
  path: string;
  target: string;
  /** Zero is primary; 1–9 are this service’s additional port slots. */
  target_port?: number;
  strip_path: boolean;
  /** Matches the path alone, not the paths under it. */
  exact: boolean;
}

export type SecretKind = "git_https" | "git_ssh" | "s3";

/** A namespace's secret, as the API shows it: never a value. */
export interface Secret {
  id: string;
  name: string;
  kind: SecretKind;
  username: string;
  public_key: string;
  fingerprint: string;
  access_key_id: string;
  created_by: string;
  created: string;
  updated: string;
}

export interface EnvVar {
  key: string;
  value: string; // empty for secrets: their values are never returned
  secret: boolean;
  /** Set when the service was created. The value cannot be changed. */
  immutable?: boolean;
  /** Run variables reach the service and its builds. Build variables reach builds only. */
  stage: "run" | "build";
}

interface Release extends RecordModel {
  port: number;
  additional_ports?: AdditionalPort[] | null;
  version: number;
  /** The runtime the release runs, copied from its version. */
  runtime: string;
  /** The runtime's own version this release runs, such as Bun's `1.4.5`, or empty when unknown. */
  runtime_version_string?: string;
  reason: "deploy" | "env";
  ref: string;
  source_filename: string;
  commit_sha: string;
  status: string;
  error: string;
  build_script: string;
}

export interface Deployment extends RecordModel {
  release: string;
  kind: string;
  status: string;
  events: { at: string; message: string }[] | null;
  expand?: { release?: Release };
}

export function currentUser() {
  return pb.authStore.isValid ? (pb.authStore.record as Account | null) : null;
}

export interface Member extends RecordModel {
  namespace: string;
  user: string;
  role: "owner" | "admin" | "developer" | "viewer";
  expand?: { user?: RecordModel & { handle: string; email: string; name: string } };
}

/** A member as the namespace list returns them: name and handle, never email. */
export interface MemberInfo {
  avatar_url?: string;
  id: string;
  role: Member["role"];
  name: string;
  handle: string;
}

export interface PlatformInfo {
  /** Whether users may create shared namespaces. */
  namespace_creation: boolean;
  /** The Grafana host behind the Monitoring tab, or "" when monitoring isn't set up. */
  monitoring_url: string;
  /** Upload files larger than this in parts of this many MB; 0 sends each file in one request. */
  file_upload_chunk_mb?: number;
  stay_current_required?: boolean;
  /** Price of one MB of file data a volume export archives, in billionths of a dollar. Zero is free. */
  export_per_mb?: number;
}

/** A namespace's limits, set by operators. An absent one is no limit. */
interface NamespaceLimits {
  cpu?: number;
  memory_mb?: number;
  storage_mb?: number;
  /** How many private networks the namespace may have. */
  networks?: number;
  /** How many pages the namespace may have. */
  pages?: number;
  /** Cap on the namespace's repository datasets, in MB. */
  limit_repo_mb?: number;
}

/** What a namespace may use, and what its running services, volumes and networks are allocated. */
export interface NamespaceUsage {
  limits: NamespaceLimits;
  used: {
    cpu: number;
    memory_mb: number;
    storage_mb: number;
    /** Bytes stored in volumes, inside the reserved sizes. */
    volume_used_bytes: number;
    volume_snapshot_used_bytes?: number;
    networks: number;
    pages: number;
    credits_per_hour: number;
    /** Disk part of credits_per_hour. Cells are the rest. */
    storage_credits_per_hour: number;
    /** Planning estimate for running on-demand services: one cell each, awake 25% of the time. Not in credits_per_hour. */
    ondemand_estimated_credits_per_hour?: number;
    repo_mb: number;
    /** Each service's repository disk, in bytes, without its build cache. A service with none is left out. */
    repos?: { service_id: string; bytes: number }[];
    /** Each family's build cache, keyed by the parent service. */
    build_caches?: { service_id: string; bytes: number }[];
  };
}

/** A web service's public hostname: `<name>.<namespace slug>.<domain>`, where domain is its region's. */
export function serviceHost(s: Pick<Service, "name" | "type">, slug: string | undefined, domain?: string) {
  return s.type === "web" && domain && slug ? `${s.name}.${slug}.${domain}` : "";
}

/** A web service's public hostname from its record's URL, or "" when it has none. */
export function serviceURLHost(s: Pick<Service, "url">) {
  return (s.url ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
}

/** A place services, volumes and networks run in, as `GET /api/platform/regions` lists it. */
export interface Region {
  id: string;
  /** DNS label, like `sgp1`. */
  name: string;
  display_name: string;
  /** ISO 3166-1 alpha-2 code, uppercase. */
  country: string;
  services_domain: string;
  /** S3 parent domain, or "" when the endpoint is off in this region. */
  s3_domain?: string;
  /** Where page hostnames live, or "" when Pages is off in this region. */
  pages_domain?: string;
  ondemand_available: boolean;
}

/** A region as a tier group carries it. */
export type ModelRegion = Pick<Region, "id" | "name" | "display_name" | "country" | "services_domain">;

/** A namespace's S3 endpoint in a region: `https://<slug>.<s3 domain>`, or "" without one. */
export function s3Endpoint(slug: string | undefined, s3Domain: string | undefined) {
  return slug && s3Domain ? `https://${slug}.${s3Domain}` : "";
}

/** A tier group as users see it: its tiers, and the runtimes built for its runner pool. */
export interface Model {
  id: string;
  name: string;
  description: string;
  /** The runner pool it's on. Volumes live on a pool; groups on the same pool share them. */
  pool: string;
  /** The region its pool is in. */
  region: ModelRegion;
  tiers: {
    id: string;
    name: string;
    cpu: number;
    memory_mb: number;
    /** Disk I/O limits per cell; absent means no limit. */
    disk_read_mbps?: number;
    disk_write_mbps?: number;
    /** Network caps per cell, in Mbit/s. Absent means that direction is unlimited. Private networks aren't capped. */
    net_up_mbps?: number;
    net_down_mbps?: number;
    /** Price of one cell for an hour, in billionths of a dollar. Zero is free. */
    credits_per_hour: number;
  }[];
  runtimes: {
    id: string;
    name: string;
    /** The newest ready build for the model's pool, such as Bun's `1.4.5`. Absent until one is ready. */
    version?: string;
    /** The runtime's record name, for example `mariadb`. `name` is the display name. */
    slug?: string;
    description: string;
    icon: string;
    example_entrypoint: string;
    example_source_filename?: string;
    example_source_code?: string;
    example_build_script?: string;
    /** When set, example_build_script is copied into the build script instead of used as its placeholder. */
    example_build_script_prefill?: boolean;
    example_entrypoint_editor?: string;
    /** Checks Compiled when this runtime is selected on the new-service form. */
    compiled_default?: boolean;
    /** Placeholder for the binary path when the source is a repository. */
    target_binary_example?: string;
    /** Path copied into the binary field when Code editor is selected. */
    target_binary_example_editor?: string;
    /** A ready-to-use application: its own command, a default port, maybe private. */
    application: boolean;
    ondemand?: boolean;
    entrypoint?: string;
    default_port?: number;
    /** Additional listeners and path routes a new service starts with. A listener's position is its slot, starting at 1. */
    default_additional_ports?: { port: number; label?: string; routes?: { path: string; exact?: boolean; strip_path?: boolean }[] }[];
    private: boolean;
    /** Variables a service must set. `secret` stores the value as a secret. `immutable` locks it after the service is created. `default` is filled in on the new-service form. */
    required_envs?: Record<string, { type?: "service"; runtime?: string; secret: boolean; description?: string; immutable?: boolean; default?: string }>;
    /** Smallest tier this runtime accepts. Zero or absent means no minimum. */
    min_cpu?: number;
    min_memory_mb?: number;
    /** Whether the runtime offers a console shell or service operations. */
    shell?: boolean;
    rpc?: boolean;
    /** Where an application keeps its data, under /srv. Absent means the path can be chosen. */
    required_mount_path?: string;
    /** A link to the runtime's documentation of its environment variables. */
    env_reference?: string;
    /** Advisory needs for this creation. The API still accepts the service without them. */
    requirements?: {
      private_network?: boolean;
      services?: { runtime: string }[];
    };
  }[];
}

/** API activity describes acceptance, not eventual runner completion. */
export interface ActivityEvent {
  id: string;
  namespace: string;
  sequence: number;
  created: string;
  action: string;
  source: string;
  actor_kind: string;
  actor_id: string;
  actor_label: string;
  resource_type: string;
  resource_id: string;
  resource_name: string;
  result: string;
  error_code: string;
  details: Record<string, unknown>;
}
export interface ActivityPageResult { items: ActivityEvent[]; next_cursor: string; }

export interface TrafficConfig {
  hidden: boolean;
  id: string;
  name: string;
  description: string;
  icon: string;
  kind: string;
  selected: boolean;
  available: boolean;
  reason: string;
}
export interface ServiceTrafficConfigs {
  can_write: boolean;
  items: TrafficConfig[];
  selected: string[];
}
