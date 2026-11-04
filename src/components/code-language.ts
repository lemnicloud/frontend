import { useEffect, useState } from "react";
import { LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import type { Extension } from "@uiw/react-codemirror";

export function useCodeLanguage(filename: string) {
  const [extension, setExtension] = useState<Extension | null>(null);
  const [name, setName] = useState("Plain text");

  useEffect(() => {
    let current = true;
    const description = LanguageDescription.matchFilename(languages, filename.trim().toLowerCase());
    setExtension(null);
    setName(description?.name ?? "Plain text");
    if (description) {
      void description.load().then((support) => {
        if (current) setExtension(() => support);
      }).catch(() => {
        if (current) setName("Plain text");
      });
    }
    return () => {
      current = false;
    };
  }, [filename]);

  return { extension, name };
}
