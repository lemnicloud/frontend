import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { pb, currentUser, type Account, type Namespace } from "@/lib/pb";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const pictureTypes = ["image/jpeg", "image/png", "image/svg+xml", "image/gif", "image/webp"];
const pictureMaxBytes = 5 * 1024 * 1024;

/** The signed-in account, including changes saved on the profile page. */
export function useAccount() {
  const [user, setUser] = useState<Account | null>(() => currentUser());
  useEffect(() => pb.authStore.onChange(() => setUser(currentUser())), []);
  return user;
}

export function fileURL(record: { id: string; collectionId: string; collectionName: string } | null | undefined, filename?: string) {
  if (!record?.id || !filename) return "";
  return pb.files.getURL(record, filename);
}

/** Picture shown for a namespace: the owner’s account picture when it is personal, its own picture when shared. */
export function namespacePicture(namespace: Namespace, user: Account | null) {
  if (namespace.kind === "personal") {
    if (user && namespace.personal_for === user.id) return fileURL(user, user.avatar);
    return namespace.avatar_url || "";
  }
  if (namespace.kind === "shared") return fileURL(namespace, namespace.avatar);
  return "";
}

/** Square picture, or the first letters on a flat primary tile. */
export function Mark({ src, label, letters = 1, className }: { src?: string; label: string; letters?: number; className?: string }) {
  const text = (label || "?").trim().replace(/^@/, "").slice(0, letters).toUpperCase() || "?";
  return (
    <span className={cn("brand-mark pixel-corners inline-flex shrink-0 items-center justify-center overflow-hidden font-semibold", className)}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : text}
    </span>
  );
}

/** Upload or remove a picture. The parent saves it with the rest of the form. */
export function PicturePicker({
  src,
  label,
  letters = 1,
  file,
  removed,
  onPick,
  onClear,
  disabled,
  className,
}: {
  src?: string;
  label: string;
  letters?: number;
  file: File | null;
  removed: boolean;
  onPick: (file: File) => void;
  onClear: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const shown = preview || (removed ? "" : src);
  const canRemove = !!file || (!!src && !removed);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Mark src={shown} label={label} letters={letters} className={className} />
      <div className="flex gap-2">
        <Button type="button" variant="outline" disabled={disabled} onClick={() => input.current?.click()}>
          Upload
        </Button>
        {canRemove && (
          <Button type="button" variant="outline" disabled={disabled} onClick={onClear}>
            Remove
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={pictureTypes.join(",")}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (!picked) return;
          if (picked.type && !pictureTypes.includes(picked.type)) {
            toast.error("Use a JPEG, PNG, SVG, GIF or WebP.");
            return;
          }
          if (picked.size > pictureMaxBytes) {
            toast.error("Picture must be 5 MB or smaller.");
            return;
          }
          onPick(picked);
        }}
      />
    </div>
  );
}
