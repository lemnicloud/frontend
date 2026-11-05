import { useParams } from "@tanstack/react-router";
import { RepositoriesSection } from "@/pages/Repositories";
import { VolumesSection } from "@/pages/Volumes";

export function StoragePage() {
  const { ns } = useParams({ from: "/shell/ns/$ns/storage" });
  return (
    <div className="flex w-full flex-col gap-10 p-6">
      <div>
        <h1 className="text-2xl">Storage</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">Repository checkouts and disks that stay across deploys.</p>
      </div>
      <RepositoriesSection ns={ns} />
      <VolumesSection ns={ns} />
    </div>
  );
}
