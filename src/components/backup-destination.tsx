import { GoogleDriveDestination } from "@/components/backup-providers/google-drive";

// The scheduler owns connection IDs. Provider-specific setup stays in its module.
export function BackupDestination({ namespace, value, onChange }: { namespace: string; value: string; onChange: (connection: string) => void }) {
  return <GoogleDriveDestination namespace={namespace} value={value} onChange={onChange} />;
}
