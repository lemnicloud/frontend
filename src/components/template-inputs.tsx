import { useId, useState } from "react";
import { Copy, RefreshCw } from "lucide-react";
import { generatePassword, isPasswordField } from "@/lib/operation-fields";
import { inputOrder, inputProblem, type ServiceTemplate } from "@/lib/service-templates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** A template's questions. A password that offers generation is already filled in. */
export function TemplateInputs({ template, keys, values, onChange, replaced, disabled }: {
  template: ServiceTemplate;
  /** Only these, when some are already settled. */
  keys?: string[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  /** Filled-in passwords replace ones shown before a reload. */
  replaced?: boolean;
  disabled?: boolean;
}) {
  const prefix = useId();
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<Record<string, string>>({});
  const copy = async (key: string) => {
    try {
      await navigator.clipboard.writeText(values[key] ?? "");
      setNotice((old) => ({ ...old, [key]: "Copied." }));
    } catch {
      setNotice((old) => ({ ...old, [key]: "Copy isn’t available. Use Show to copy it yourself." }));
    }
  };
  return (
    <div className="grid gap-4">
      {inputOrder(template).filter((key) => !keys || keys.includes(key)).map((key) => {
        const field = template.inputs[key];
        const id = `${prefix}-${key}`;
        const value = values[key] ?? "";
        const secret = isPasswordField(field);
        const problem = touched[key] ? inputProblem(field, value) : "";
        const shared = {
          id,
          value,
          disabled,
          placeholder: field.placeholder,
          maxLength: field.max_length,
          "aria-invalid": !!problem,
          "aria-describedby": `${id}-help`,
          onBlur: () => setTouched((old) => ({ ...old, [key]: true })),
        };
        return (
          <div key={key} className="grid min-w-0 gap-1.5">
            <Label htmlFor={id}>{field.label}</Label>
            {field.type === "textarea" ? (
              <Textarea {...shared} onChange={(e) => onChange(key, e.target.value)} />
            ) : (
              <div className="flex gap-2">
                <Input {...shared} className={secret ? "font-mono" : undefined} type={secret ? (revealed[key] ? "text" : "password") : field.type} autoComplete={secret ? "new-password" : "off"} spellCheck={false} onChange={(e) => onChange(key, e.target.value)} />
                {secret && <Button type="button" variant="outline" disabled={disabled} aria-label={`${revealed[key] ? "Hide" : "Show"} ${field.label}`} onClick={() => setRevealed((old) => ({ ...old, [key]: !old[key] }))}>{revealed[key] ? "Hide" : "Show"}</Button>}
              </div>
            )}
            {secret && (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="ghost" disabled={disabled || !value} aria-label={`Copy ${field.label}`} onClick={() => void copy(key)}><Copy className="size-3.5" />Copy</Button>
                {field.type === "password_random" && <Button type="button" size="sm" variant="ghost" disabled={disabled} aria-label={`Generate another ${field.label}`} onClick={() => { onChange(key, generatePassword(field)); setNotice((old) => ({ ...old, [key]: "" })); }}><RefreshCw className="size-3.5" />Generate another</Button>}
              </div>
            )}
            <p id={`${id}-help`} aria-live="polite" className={problem ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
              {problem || notice[key] || (field.type === "password_random" ? (replaced ? "Filled in for you. It replaces the one shown earlier." : "Filled in for you. It’s shown again when setup finishes.") : field.description)}
            </p>
          </div>
        );
      })}
    </div>
  );
}
