import { GoogleDriveDestination } from "@/components/backup-providers/google-drive";

// The scheduler owns connection IDs. Provider-specific setup stays in its module.
export function BackupDestination({ namespace, namespaceSlug, value, onChange }: { namespace: string; namespaceSlug: string; value: string; onChange: (connection: string) => void }) {
  return <GoogleDriveDestination namespace={namespace} namespaceSlug={namespaceSlug} value={value} onChange={onChange} />;
}
