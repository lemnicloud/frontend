import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export function NamespaceSettingsNav({ ns, active }: { ns: string; active: "general" | "integrations" }) {
  return <nav aria-label="Namespace settings" className="flex gap-5 border-b text-sm">
    {([{ id: "general", label: "General", to: "/ns/$ns/settings" }, { id: "integrations", label: "Integrations", to: "/ns/$ns/settings/integrations" }] as const).map((item) => <Link key={item.id} to={item.to} params={{ ns }} aria-current={active === item.id ? "page" : undefined} className={cn("border-b-2 px-1 pb-3", active === item.id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>{item.label}</Link>)}
  </nav>;
}
