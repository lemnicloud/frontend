import { useEffect, useRef, useState } from "react";
import {
  Link,
  useBlocker,
  useNavigate,
  useParams,
  useSearch,
} from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  ChevronRight,
  Copy,
  Download,
  File,
  FilePlus,
  Folder,
  FolderPlus,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { pb, currentUser, namespaceWriteErrorMessage, type MemberInfo } from "@/lib/pb";
import { measure, UploadTray, type Transfer } from "@/components/upload-tray";
import { useNamespace } from "@/pages/Overview";
import { useVolumes } from "@/pages/Volumes";
import { usePlatformInfo } from "@/components/service-controls";
import { LazyCodeEditor } from "@/components/lazy-code-editor";
import { EmptyPanel } from "@/components/console";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

type Entry = {
  name: string;
  type: "file" | "directory" | "symlink" | "special";
  size: number;
  modified: string;
};
type Reply = {
  next?: string;
  entries?: Entry[];
  total: number;
  content?: string;
  revision?: string;
};
type Request = {
  cursor?: string;
  op: string;
  path: string;
  destination?: string;
  replace?: boolean;
  revision?: string;
  content?: string;
  sort?: string;
  desc?: boolean;
  page?: number;
};
type Action = "create" | "mkdir" | "rename" | "copy" | "move" | "delete";
const join = (directory: string, name: string) =>
  directory ? `${directory}/${name}` : name;
const parent = (path: string) => path.split("/").slice(0, -1).join("/");
const basename = (path: string) => path.split("/").pop() || path;
function bytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1048576) return `${(size / 1024).toFixed(1)} KiB`;
  if (size < 1073741824) return `${(size / 1048576).toFixed(1)} MiB`;
  return `${(size / 1073741824).toFixed(2)} GiB`;
}
class FileError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
async function operation(
  volume: string,
  request: Request,
  signal?: AbortSignal,
): Promise<Reply> {
  const response = await fetch(`/api/volumes/${volume}/files`, {
    method: "POST",
    headers: {
      Authorization: pb.authStore.token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  const message = request.op === "list" || request.op === "read"
    ? data.message
    : namespaceWriteErrorMessage(response.status, data.message);
  if (!response.ok)
    throw new FileError(
      message || "The operation failed. Refresh before retrying changes.",
      response.status,
    );
  return data;
}

/** The volume page's Files tab: browse, upload, edit and manage the volume's files. */
export function VolumeFiles() {
  const { ns, volume: volumeName } = useParams({
    from: "/shell/ns/$ns/storage/$volume/files",
  });
  const search = useSearch({ from: "/shell/ns/$ns/storage/$volume/files" });
  const directory = search.path;
  const navigate = useNavigate();
  const namespace = useNamespace(ns);
  const volumes = useVolumes(namespace.data?.id);
  const volume = volumes.data?.find((v) => v.name === volumeName);
  const info = usePlatformInfo();
  const chunkBytes = (info.data?.file_upload_chunk_mb ?? 0) * 1024 * 1024;
  const members = useQuery({
    queryKey: ["members", namespace.data?.id],
    enabled: !!namespace.data?.id,
    queryFn: () =>
      pb.send<MemberInfo[]>(
        `/api/namespaces/${namespace.data!.id}/members`,
        {},
      ),
  });
  const role = currentUser()?.superadmin ? "owner" : members.data?.find(
    (m) => m.handle === currentUser()?.handle,
  )?.role;
  const writer = !!role && role !== "viewer";
  const ready =
    !!volume && volume.status === "ready" && volume.desired_state !== "deleted";
  const [sort, setSort] = useState("name");
  const [desc, setDesc] = useState(false);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<string[]>([""]);
  const [selected, setSelected] = useState<string[]>([]);
  const [action, setAction] = useState<{
    kind: Action;
    paths: string[];
  } | null>(null);
  const [value, setValue] = useState("");
  const [destination, setDestination] = useState("");
  const [destinationPage, setDestinationPage] = useState(1);
  const [destinationCursors, setDestinationCursors] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<string[]>([]);
  const [editor, setEditor] = useState<{
    path: string;
    code: string;
    original: string;
    revision: string;
  } | null>(null);
  const [editorError, setEditorError] = useState("");
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [conflict, setConflict] = useState("");
  const resolveConflict = useRef<((replace: boolean) => void) | null>(null);
  const controller = useRef<AbortController | null>(null);
  const editorController = useRef<AbortController | null>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const transferID = useRef(0);
  const stopUploads = useRef(false);
  const activeUploads = useRef(new Set<XMLHttpRequest>());
  const queryClient = useQueryClient();
  // Uploads run on their own: they keep going while you browse other folders, and only
  // leaving the file browser (or closing the tab) cancels them.
  const [uploading, setUploading] = useState(false);
  const dirty = !!editor && editor.code !== editor.original;
  useBlocker({
    shouldBlockFn: ({ current, next }) => {
      const leaving = current.pathname !== next.pathname;
      const uploadsAtStake = leaving && (uploading || activeUploads.current.size > 0);
      if (!dirty && !busy && !uploadsAtStake) return false;
      return !window.confirm(
        dirty || busy
          ? "Leave this page? Unsaved edits and active operations will be cancelled."
          : "Leave the file browser? Uploads in progress will be cancelled.",
      );
    },
    enableBeforeUnload: dirty || busy || uploading,
  });
  useEffect(
    () => () => {
      stopUploads.current = true;
      controller.current?.abort();
      editorController.current?.abort();
      resolveConflict.current?.(false);
      activeUploads.current.forEach((xhr) => xhr.abort());
    },
    [],
  );
  useEffect(() => {
    setPage(1);
    setCursors([""]);
    setSelected([]);
  }, [directory, sort, desc]);
  useEffect(() => {
    setDestinationPage(1);
    setDestinationCursors([""]);
  }, [destination]);
  // A folder change ends what belongs to the folder (an open file, a running operation),
  // but not uploads: each knows its own destination folder.
  useEffect(() => {
    setEditor(null);
    setEditorError("");
    setAction(null);
    return () => {
      controller.current?.abort();
      editorController.current?.abort();
    };
  }, [directory]);
  const listing = useQuery({
    queryKey: [
      "volume-files",
      volume?.id,
      directory,
      sort,
      desc,
      page,
      cursors[page - 1],
    ],
    enabled: writer && ready && !!volume?.s3,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: ({ signal }) =>
      operation(
        volume!.id,
        {
          op: "list",
          path: directory,
          sort,
          desc,
          page,
          cursor: cursors[page - 1] || "",
        },
        signal,
      ),
  });
  const choosingFolder = action?.kind === "copy" || action?.kind === "move";
  const folders = useQuery({
    queryKey: [
      "volume-file-destinations",
      volume?.id,
      destination,
      destinationPage,
      destinationCursors[destinationPage - 1],
    ],
    enabled: choosingFolder && !!volume,
    retry: false,
    queryFn: ({ signal }) =>
      operation(
        volume!.id,
        {
          op: "list",
          path: destination,
          sort: "name",
          page: destinationPage,
          cursor: destinationCursors[destinationPage - 1] || "",
        },
        signal,
      ),
  });

  function go(path: string) {
    void navigate({
      to: "/ns/$ns/storage/$volume/files",
      params: { ns, volume: volumeName },
      search: { path },
    });
  }
  function askReplace(path: string) {
    return new Promise<boolean>((resolve) => {
      resolveConflict.current = resolve;
      setConflict(path);
    });
  }
  function answerConflict(replace: boolean) {
    setConflict("");
    resolveConflict.current?.(replace);
    resolveConflict.current = null;
  }
  function refresh() {
    setSelected([]);
    void listing.refetch();
  }
  function startAction(kind: Action, paths = selected) {
    setValue(kind === "rename" ? basename(paths[0]) : "");
    setDestination(directory);
    setAction({ kind, paths });
  }
  // All callers pass complete relative paths; names alone are joined at selection time.
  async function runAction() {
    if (!volume || !action) return;
    setBusy(true);
    setAction(null);
    setResults([]);
    controller.current = new AbortController();
    const paths =
      action.kind === "create" || action.kind === "mkdir"
        ? [join(directory, value)]
        : action.paths;
    let completed = 0;
    for (const path of paths) {
      if (controller.current.signal.aborted) break;
      const request: Request = {
        op: action.kind,
        path,
        ...(action.kind === "rename"
          ? { destination: join(parent(path), value) }
          : choosingFolder
            ? { destination: join(destination, basename(path)) }
            : {}),
      };
      try {
        try {
          await operation(volume.id, request, controller.current.signal);
        } catch (error) {
          if (
            error instanceof FileError &&
            error.status === 409 &&
            request.destination
          ) {
            if (
              !(await askReplace(request.destination)) ||
              controller.current.signal.aborted
            ) {
              setResults((r) => [...r, `Skipped ${basename(path)}`]);
              continue;
            }
            await operation(
              volume.id,
              { ...request, replace: true },
              controller.current.signal,
            );
          } else throw error;
        }
        completed++;
        setResults((r) => [...r, `Completed ${basename(path)}`]);
      } catch (error) {
        setResults((r) => [
          ...r,
          `${basename(path)}: ${error instanceof Error ? error.message : "Failed"}`,
        ]);
      }
    }
    setBusy(false);
    setAction(null);
    refresh();
    if (completed)
      toast.success(
        `${completed} operation${completed === 1 ? "" : "s"} completed`,
      );
  }
  async function openFile(path: string) {
    if (!volume || opening) return;
    setOpening(true);
    editorController.current?.abort();
    editorController.current = new AbortController();
    setEditorError("");
    try {
      const data = await operation(
        volume.id,
        { op: "read", path },
        editorController.current.signal,
      );
      setEditor({
        path,
        code: data.content || "",
        original: data.content || "",
        revision: data.revision || "",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Cannot open file");
    } finally {
      setOpening(false);
    }
  }
  async function saveText() {
    if (!editor || !volume) return;
    setSaving(true);
    editorController.current = new AbortController();
    setEditorError("");
    try {
      const data = await operation(
        volume.id,
        {
          op: "write",
          path: editor.path,
          content: editor.code,
          revision: editor.revision,
        },
        editorController.current.signal,
      );
      setEditor((current) =>
        current && current.path === editor.path
          ? { ...current, original: editor.code, revision: data.revision || "" }
          : current,
      );
      refresh();
      toast.success("File saved");
    } catch (error) {
      setEditorError(
        error instanceof Error
          ? error.message
          : "Couldn’t save. Your edits are preserved.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function download(paths: string[]) {
    if (!volume) return;
    for (const path of paths) {
      try {
        const data = await pb.send<{ url: string }>(
          `/api/volumes/${volume.id}/files/download`,
          { method: "POST", body: { path } },
        );
        const a = document.createElement("a");
        a.href = data.url;
        a.download = basename(path);
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Download failed");
      }
    }
  }
  /** Uploads one file, in parts when the platform sets a chunk size and the file is larger. */
  function uploadOne(
    file: globalThis.File,
    replace: boolean,
    id: number,
    targetDirectory: string,
  ): Promise<number> {
    return chunkBytes > 0 && file.size > chunkBytes
      ? uploadChunked(file, replace, id, targetDirectory)
      : uploadWhole(file, replace, id, targetDirectory);
  }
  /**
   * Sends a file in parts of chunkBytes, each its own request, so a proxy that caps the size of
   * one request lets it through. Starts an upload, sends the parts in order (a part that fails
   * on the network or with a server error is tried twice more), then completes it. Cancelling or
   * failing drops the upload and its parts. Resolves with the status that ended it, as
   * uploadWhole does: 409 when the name is taken and replace wasn't asked for.
   */
  async function uploadChunked(
    file: globalThis.File,
    replace: boolean,
    id: number,
    targetDirectory: string,
  ): Promise<number> {
    const path = join(targetDirectory, file.name);
    const base = `/api/volumes/${volume!.id}/files/uploads`;
    const headers = { Authorization: pb.authStore.token, "Content-Type": "application/json" };
    const update = (patch: Partial<Transfer>) =>
      setTransfers((rows) => rows.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    const finish = (state: string) => update({ state, xhr: undefined, finishedAt: performance.now() });
    const message = async (res: Response, fallback: string) => {
      const body = await res.json().catch(() => ({}));
      return namespaceWriteErrorMessage(res.status, body.message) || fallback;
    };
    update({ state: "Uploading", loaded: 0, speed: 0, samples: [], startedAt: performance.now(), measuredAt: undefined, measuredLoaded: undefined, finishedAt: undefined });

    let start: Response;
    try {
      start = await fetch(base, { method: "POST", headers, body: JSON.stringify({ path, replace }) });
    } catch {
      finish("Connection lost. Refresh before retrying.");
      return 0;
    }
    if (start.status === 409) return 409;
    if (!start.ok) {
      finish(await message(start, "Upload failed; refresh before retrying."));
      return start.status;
    }
    const { upload_id: upload } = await start.json();
    const drop = () => fetch(`${base}/${upload}?path=${encodeURIComponent(path)}`, { method: "DELETE", headers }).catch(() => undefined);

    // One part over XHR, for its progress. aborted means the user cancelled.
    const sendPart = (blob: Blob, number: number, before: number) =>
      new Promise<{ status: number; etag?: string; error?: string; aborted?: boolean }>((resolve) => {
        const xhr = new XMLHttpRequest();
        activeUploads.current.add(xhr);
        xhr.open("PUT", `${base}/${upload}/parts/${number}?path=${encodeURIComponent(path)}`);
        xhr.setRequestHeader("Authorization", pb.authStore.token);
        xhr.setRequestHeader("Content-Type", "application/octet-stream");
        update({ xhr });
        xhr.upload.onprogress = (e) =>
          setTransfers((rows) => rows.map((t) => (t.id === id ? { ...t, ...measure(t, before + e.loaded) } : t)));
        const done = (result: { status: number; etag?: string; error?: string; aborted?: boolean }) => {
          activeUploads.current.delete(xhr);
          resolve(result);
        };
        xhr.onload = () => {
          let body: { etag?: string; message?: string } = {};
          try {
            body = JSON.parse(xhr.responseText);
          } catch {}
          done({ status: xhr.status, etag: body.etag, error: namespaceWriteErrorMessage(xhr.status, body.message) });
        };
        xhr.onerror = () => done({ status: 0 });
        xhr.onabort = () => done({ status: 0, aborted: true });
        xhr.send(blob);
      });

    const parts: { number: number; etag: string }[] = [];
    for (let offset = 0, number = 1; offset < file.size; offset += chunkBytes, number++) {
      if (stopUploads.current) {
        await drop();
        finish("Cancelled");
        return 0;
      }
      const blob = file.slice(offset, offset + chunkBytes);
      for (let attempt = 0; ; attempt++) {
        const res = await sendPart(blob, number, offset);
        if (res.aborted) {
          await drop();
          finish("Cancelled");
          return 0;
        }
        if (res.status >= 200 && res.status < 300 && res.etag) {
          parts.push({ number, etag: res.etag });
          break;
        }
        const retry = res.status === 0 || res.status === 429 || res.status >= 500;
        if (retry && attempt < 2) {
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
          continue;
        }
        await drop();
        finish(res.error || (res.status === 0 ? "Connection lost. Refresh before retrying." : "Upload failed; refresh before retrying."));
        return res.status;
      }
    }

    // Every byte is there; the runner joins the parts.
    update({ loaded: file.size, xhr: undefined });
    let complete: Response;
    try {
      complete = await fetch(`${base}/${upload}/complete`, { method: "POST", headers, body: JSON.stringify({ path, replace, parts }) });
    } catch {
      finish("Connection lost. Refresh before retrying.");
      return 0;
    }
    if (!complete.ok) {
      await drop();
      if (complete.status === 409) return 409;
      finish(await message(complete, "Upload failed; refresh before retrying."));
      return complete.status;
    }
    finish("Completed");
    return 200;
  }
  function uploadWhole(
    file: globalThis.File,
    replace: boolean,
    id: number,
    targetDirectory: string,
  ): Promise<number> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      activeUploads.current.add(xhr);
      xhr.open(
        "PUT",
        `/api/volumes/${volume!.id}/files/upload?path=${encodeURIComponent(join(targetDirectory, file.name))}&replace=${replace}`,
      );
      xhr.setRequestHeader("Authorization", pb.authStore.token);
      xhr.setRequestHeader("Content-Type", "application/octet-stream");
      const update = (patch: Partial<Transfer>) =>
        setTransfers((rows) =>
          rows.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        );
      // A replace after a conflict starts the measurements over.
      update({ xhr, state: "Uploading", loaded: 0, speed: 0, samples: [], startedAt: performance.now(), measuredAt: undefined, measuredLoaded: undefined, finishedAt: undefined });
      xhr.upload.onprogress = (e) =>
        setTransfers((rows) =>
          rows.map((t) => (t.id === id ? { ...t, ...measure(t, e.loaded) } : t)),
        );
      xhr.onload = () => {
        activeUploads.current.delete(xhr);
        if (xhr.status >= 200 && xhr.status < 300)
          update({ loaded: file.size, state: "Completed", xhr: undefined, finishedAt: performance.now() });
        else if (xhr.status !== 409) {
          let message: string | undefined;
          try {
            message = JSON.parse(xhr.responseText).message;
          } catch {}
          update({ state: namespaceWriteErrorMessage(xhr.status, message) || "Upload failed; refresh before retrying.", xhr: undefined, finishedAt: performance.now() });
        }
        resolve(xhr.status);
      };
      xhr.onerror = () => {
        activeUploads.current.delete(xhr);
        update({
          state: "Connection lost. Refresh before retrying.",
          xhr: undefined,
        });
        resolve(0);
      };
      xhr.onabort = () => {
        activeUploads.current.delete(xhr);
        update({ state: "Cancelled", xhr: undefined });
        resolve(0);
      };
      xhr.send(file);
    });
  }
  async function upload(files: FileList | null) {
    if (!files || !volume) return;
    const targetDirectory = directory;
    const volumeID = volume.id;
    stopUploads.current = false;
    setUploading(true);
    // The listing of the folder a file went to, whichever folder is open by then.
    const showArrival = () => {
      void queryClient.invalidateQueries({ queryKey: ["volume-files", volumeID, targetDirectory] });
    };
    // Every chosen file shows at once, queued, and they upload one after another.
    const queue = Array.from(files).map((file) => ({ file, id: ++transferID.current }));
    setTransfers((rows) => [
      ...rows,
      ...queue.map(({ file, id }): Transfer => ({ id, name: file.name, size: file.size, loaded: 0, state: "Queued", speed: 0, samples: [] })),
    ]);
    for (const { file, id } of queue) {
      if (stopUploads.current) {
        setTransfers((rows) => rows.map((t) => (t.id === id && t.state === "Queued" ? { ...t, state: "Cancelled" } : t)));
        continue;
      }
      let status = await uploadOne(file, false, id, targetDirectory);
      if (status === 409) {
        if (
          (await askReplace(join(targetDirectory, file.name))) &&
          !stopUploads.current
        )
          status = await uploadOne(file, true, id, targetDirectory);
        else
          setTransfers((rows) =>
            rows.map((t) =>
              t.id === id ? { ...t, state: "Skipped", xhr: undefined } : t,
            ),
          );
      }
      if (status >= 200 && status < 300) showArrival();
    }
    setUploading(false);
  }
  /** Stops every upload: the one running and those still waiting. */
  function cancelUploads() {
    stopUploads.current = true;
    activeUploads.current.forEach((xhr) => xhr.abort());
  }
  const entries = listing.data?.entries || [];
  const selectableCount = entries.filter((e) => e.type !== "special").length;
  const selectedEntries = entries.filter((entry) =>
    selected.includes(join(directory, entry.name)),
  );
  const canDownload =
    selectedEntries.length > 0 &&
    selectedEntries.every((entry) => entry.type === "file");
  const validName =
    !!value &&
    value !== "." &&
    value !== ".." &&
    !value.includes("/") &&
    !value.includes("\0") &&
    !value.startsWith(".angel-file-");
  return (
    <div className="flex min-w-0 w-full flex-col gap-5">
      {volume?.service && (
        <p className="border border-warning/30 bg-warning/5 p-3 text-sm">
          This volume is attached to a service. File changes take effect
          immediately and may disrupt the application.
        </p>
      )}
      {namespace.isError || volumes.isError || members.isError ? (
        <div role="alert" className="border p-4 text-sm">
          Volume information couldn’t be loaded.
          <Button
            variant="link"
            onClick={() => {
              void namespace.refetch();
              void volumes.refetch();
              void members.refetch();
            }}
          >
            Retry
          </Button>
        </div>
      ) : !volumes.isFetched || !members.isFetched ? (
        <Skeleton className="h-40" />
      ) : !volume ? (
        <p role="alert">Volume not found.</p>
      ) : !writer ? (
        <p role="alert" className="border p-4 text-sm">
          Only owners, admins, and developers can access volume files.
        </p>
      ) : !ready ? (
        <p role="alert" className="border p-4 text-sm">
          This volume is not ready for file access.
        </p>
      ) : !volume.s3 ? (
        <EmptyPanel
          icon={Folder}
          title="Turn on S3 to browse files"
          description="File browsing uses S3. Open the S3 tab to turn it on, then you can list, upload, and edit files here. Private access stays closed to anyone without a key."
        >
          <Button asChild>
            <Link
              to="/ns/$ns/storage/$volume/s3"
              params={{ ns, volume: volumeName }}
            >
              Open S3 settings
            </Link>
          </Button>
        </EmptyPanel>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav
              aria-label="Volume directory"
              className="flex min-w-0 flex-wrap items-center gap-1 text-sm"
            >
              <button className="hover:underline" onClick={() => go("")}>
                Root
              </button>
              {directory
                .split("/")
                .filter(Boolean)
                .map((part, i) => (
                  <span
                    key={i}
                    className="inline-flex min-w-0 items-center gap-1"
                  >
                    <ChevronRight className="size-3 text-muted-foreground" />
                    <button
                      className="break-all hover:underline"
                      onClick={() =>
                        go(
                          directory
                            .split("/")
                            .slice(0, i + 1)
                            .join("/"),
                        )
                      }
                    >
                      {part}
                    </button>
                  </span>
                ))}
            </nav>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={refresh}
                disabled={listing.isFetching}
                aria-label="Refresh"
                title="Refresh"
              >
                <RefreshCw
                  className={
                    listing.isFetching ? "size-4 animate-spin" : "size-4"
                  }
                />
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => startAction("mkdir", [])}
              >
                <FolderPlus className="size-4" />
                Folder
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => startAction("create", [])}
              >
                <FilePlus className="size-4" />
                File
              </Button>
              <Button
                size="sm"
                onClick={() => uploadInput.current?.click()}
                disabled={
                  busy || uploading
                }
              >
                <Upload className="size-4" />
                Upload
              </Button>
              <input
                ref={uploadInput}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  void upload(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger className="w-36" aria-label="Sort files">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="size">Size</SelectItem>
                <SelectItem value="modified">Modified</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="ghost" size="sm" onClick={() => setDesc(!desc)}>
              {desc ? "Descending" : "Ascending"}
            </Button>
            {selected.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                <span className="text-xs text-muted-foreground">
                  {selected.length} selected
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!canDownload || busy}
                  onClick={() => void download(selected)}
                >
                  <Download className="size-3" />
                  Download
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    busy ||
                    selectedEntries.some(
                      (e) => e.type !== "file" && e.type !== "directory",
                    )
                  }
                  onClick={() => startAction("copy")}
                >
                  <Copy className="size-3" />
                  Copy
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => startAction("move")}
                >
                  Move
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={busy}
                  onClick={() => startAction("delete")}
                >
                  <Trash2 className="size-3" />
                  Delete
                </Button>
              </div>
            )}
          </div>
          {listing.isError ? (
            <p
              role="alert"
              className="border border-destructive/20 p-4 text-sm text-destructive"
            >
              {listing.error.message}
            </p>
          ) : listing.isPending ? (
            <Skeleton className="h-48" />
          ) : (
            <div className="overflow-x-auto border">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/30 text-xs text-muted-foreground">
                  <tr>
                    <th className="w-10 p-3">
                      <Checkbox
                        aria-label="Select all files on this page"
                        checked={
                          selectableCount > 0 &&
                          selected.length === selectableCount
                        }
                        onCheckedChange={(v) =>
                          setSelected(
                            v
                              ? entries
                                  .filter((e) => e.type !== "special")
                                  .map((e) => join(directory, e.name))
                              : [],
                          )
                        }
                      />
                    </th>
                    <th className="p-3">Name</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Size</th>
                    <th className="p-3">Modified</th>
                    <th className="p-3">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {directory && (
                    <tr>
                      <td />
                      <td className="p-3" colSpan={5}>
                        <button
                          className="inline-flex items-center gap-2 hover:underline"
                          onClick={() => go(parent(directory))}
                        >
                          <ArrowUp className="size-4" />
                          Parent directory
                        </button>
                      </td>
                    </tr>
                  )}
                  {entries.map((entry) => {
                    const path = join(directory, entry.name);
                    return (
                      <tr key={entry.name} className="hover:bg-muted/20">
                        <td className="p-3">
                          <Checkbox
                            aria-label={`Select ${entry.name}`}
                            disabled={entry.type === "special" || busy}
                            checked={selected.includes(path)}
                            onCheckedChange={(checked) =>
                              setSelected((items) =>
                                checked
                                  ? [...items, path]
                                  : items.filter((item) => item !== path),
                              )
                            }
                          />
                        </td>
                        <td className="max-w-sm p-3">
                          <button
                            disabled={
                              entry.type === "symlink" ||
                              entry.type === "special" ||
                              opening
                            }
                            className="flex max-w-full items-center gap-2 text-left hover:underline disabled:no-underline"
                            onClick={() =>
                              entry.type === "directory"
                                ? go(path)
                                : void openFile(path)
                            }
                          >
                            {entry.type === "directory" ? (
                              <Folder className="size-4 shrink-0 text-primary" />
                            ) : entry.type === "symlink" ? (
                              <Link2 className="size-4 shrink-0 text-muted-foreground" />
                            ) : (
                              <File className="size-4 shrink-0 text-muted-foreground" />
                            )}
                            <span className="break-all font-mono text-xs">
                              {entry.name}
                            </span>
                          </button>
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">
                          {entry.type}
                        </td>
                        <td className="whitespace-nowrap p-3 font-mono text-xs text-muted-foreground">
                          {entry.type === "file" ? bytes(entry.size) : "—"}
                        </td>
                        <td className="whitespace-nowrap p-3 text-xs text-muted-foreground">
                          {new Date(entry.modified).toLocaleString()}
                        </td>
                        <td className="p-3">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Actions for ${entry.name}`}
                                disabled={busy || entry.type === "special"}
                              >
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                disabled={entry.type !== "file"}
                                onSelect={() => void openFile(path)}
                              >
                                <Pencil />
                                Edit text
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={entry.type !== "file"}
                                onSelect={() => void download([path])}
                              >
                                <Download />
                                Download
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onSelect={() => startAction("rename", [path])}
                              >
                                Rename
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() => startAction("move", [path])}
                              >
                                Move
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={entry.type === "symlink"}
                                onSelect={() => startAction("copy", [path])}
                              >
                                Copy
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => startAction("delete", [path])}
                              >
                                <Trash2 />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                  {!entries.length && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-10 text-center text-muted-foreground"
                      >
                        No files in this directory yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>
              {listing.data?.total ?? 0} entries · Page {page}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || listing.isFetching}
                onClick={() => {
                  setPage(page - 1);
                  setSelected([]);
                }}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!listing.data?.next || listing.isFetching}
                onClick={() => {
                  setCursors((items) => [
                    ...items.slice(0, page),
                    listing.data?.next || "",
                  ]);
                  setPage(page + 1);
                  setSelected([]);
                }}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
      {busy && (
        <div
          role="status"
          className="flex items-center justify-between border p-3 text-sm"
        >
          <span className="flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" />
            Operation in progress…
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              controller.current?.abort();
              answerConflict(false);
            }}
          >
            Cancel remaining work
          </Button>
        </div>
      )}
      {!!results.length && (
        <div
          className="max-h-48 overflow-auto border p-3 text-xs"
          aria-live="polite"
        >
          {results.map((result, i) => (
            <p key={i} className="py-1">
              {result}
            </p>
          ))}
        </div>
      )}
      {!!transfers.length && (
        <UploadTray
          transfers={transfers}
          onCancelAll={uploading ? cancelUploads : undefined}
          onClearFinished={() =>
            setTransfers((rows) =>
              rows.filter((t) => t.state === "Uploading" || t.state === "Queued"),
            )
          }
        />
      )}
      <Dialog
        open={!!action}
        onOpenChange={(open) => {
          if (!busy && !open) setAction(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {action?.kind === "delete"
                ? `Delete ${action.paths.length} item(s)?`
                : action?.kind === "mkdir"
                  ? "Create folder"
                  : action?.kind === "create"
                    ? "Create file"
                    : action?.kind === "rename"
                      ? "Rename"
                      : `${action?.kind === "copy" ? "Copy" : "Move"} to folder`}
            </DialogTitle>
            <DialogDescription>
              {action?.kind === "delete"
                ? "Folders are deleted recursively. This cannot be undone. The volume itself is kept."
                : choosingFolder
                  ? "Choose an existing destination folder. Conflicts require an explicit replace or skip decision."
                  : "Use a name without slashes. Existing files are never overwritten silently."}
            </DialogDescription>
          </DialogHeader>
          {action?.kind === "delete" ? (
            <ul className="max-h-40 overflow-auto text-xs">
              {action.paths.map((p) => (
                <li key={p} className="break-all py-1 font-mono">
                  {p}
                </li>
              ))}
            </ul>
          ) : choosingFolder ? (
            <div className="grid gap-3">
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!destination}
                  onClick={() => setDestination(parent(destination))}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDestination("")}
                >
                  Root
                </Button>
                <p className="self-center break-all font-mono text-xs">
                  /{destination}
                </p>
              </div>
              {folders.isError ? (
                <p role="alert" className="text-sm text-destructive">
                  {folders.error.message}
                </p>
              ) : (
                <div className="max-h-56 overflow-auto border">
                  {folders.isFetching && (
                    <p className="p-3 text-xs">Loading…</p>
                  )}
                  {folders.data?.entries
                    ?.filter((e) => e.type === "directory")
                    .map((e) => (
                      <button
                        key={e.name}
                        className="flex w-full items-center gap-2 p-3 text-left text-sm hover:bg-muted"
                        onClick={() =>
                          setDestination(join(destination, e.name))
                        }
                      >
                        <Folder className="size-4" />
                        {e.name}
                      </button>
                    ))}
                  {!folders.isFetching &&
                    !folders.data?.entries?.some(
                      (e) => e.type === "directory",
                    ) && (
                      <p className="p-3 text-xs text-muted-foreground">
                        No subfolders
                      </p>
                    )}
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span>Page {destinationPage}</span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={destinationPage <= 1 || folders.isFetching}
                    onClick={() => setDestinationPage(destinationPage - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!folders.data?.next || folders.isFetching}
                    onClick={() => {
                      setDestinationCursors((items) => [
                        ...items.slice(0, destinationPage),
                        folders.data?.next || "",
                      ]);
                      setDestinationPage(destinationPage + 1);
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
              <Label htmlFor="destination">
                Or enter a relative folder path
              </Label>
              <Input
                id="destination"
                value={destination}
                onChange={(e) =>
                  setDestination(e.target.value.replace(/^\/+/, ""))
                }
              />
            </div>
          ) : (
            <div className="grid gap-2">
              <Label htmlFor="file-name">Name</Label>
              <Input
                id="file-name"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoFocus
              />
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setAction(null)}
            >
              Cancel
            </Button>
            <Button
              variant={action?.kind === "delete" ? "destructive" : "default"}
              disabled={
                busy ||
                (choosingFolder
                  ? !folders.isSuccess || folders.isFetching
                  : action?.kind !== "delete" && !validName)
              }
              onClick={() => void runAction()}
            >
              {busy && <Loader2 className="animate-spin" />}Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!conflict}
        onOpenChange={(open) => {
          if (!open) answerConflict(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Destination already exists</DialogTitle>
            <DialogDescription>
              Replacing removes the existing destination and its contents. Skip
              to keep it.
            </DialogDescription>
          </DialogHeader>
          <p className="break-all font-mono text-sm">{conflict}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => answerConflict(false)}>
              Skip
            </Button>
            <Button variant="destructive" onClick={() => answerConflict(true)}>
              Replace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!editor}
        onOpenChange={(open) => {
          if (
            !open &&
            !saving &&
            (!dirty || window.confirm("Discard unsaved edits?"))
          ) {
            setEditor(null);
            setEditorError("");
          }
        }}
      >
        <DialogContent className="flex h-[90svh] max-w-[96vw] flex-col sm:max-w-[90rem]">
          <DialogHeader>
            <DialogTitle className="break-all font-mono text-sm">
              {editor?.path}
            </DialogTitle>
            <DialogDescription>
              UTF-8 text · 2 MiB maximum · Changes affect the live volume
              immediately.
            </DialogDescription>
          </DialogHeader>
          {editor && (
            <div className="min-h-0 flex-1 overflow-auto">
              <LazyCodeEditor
                id="volume-editor"
                label="File contents"
                filename={basename(editor.path)}
                value={editor.code}
                onChange={(code) => setEditor((e) => (e ? { ...e, code } : e))}
                height="calc(90svh - 16rem)"
                allowFullscreen={false}
                maxBytes={2 * 1024 * 1024}
                dirty={dirty}
                valid={
                  new TextEncoder().encode(editor.code).length <=
                  2 * 1024 * 1024
                }
                saving={saving}
                onSave={() => void saveText()}
              />
            </div>
          )}
          {editorError && (
            <p role="alert" className="text-sm text-destructive">
              {editorError} Your edits are preserved.
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => {
                if (
                  editor &&
                  window.confirm("Reload from disk and discard your edits?")
                )
                  void openFile(editor.path);
              }}
            >
              Reload from disk
            </Button>
            <Button
              disabled={
                !dirty ||
                saving ||
                new TextEncoder().encode(editor?.code || "").length >
                  2 * 1024 * 1024
              }
              onClick={() => void saveText()}
            >
              {saving ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save file
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
