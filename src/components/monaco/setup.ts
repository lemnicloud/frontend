// Monaco, trimmed to highlighting: the core editor, a few editing contributions and the
// Monarch tokenizers. No language services or IntelliSense workers, and nothing from a CDN.
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/features/codicon/register";
import "monaco-editor/features/bracketMatching/register";
import "monaco-editor/features/clipboard/register";
import "monaco-editor/features/comment/register";
import "monaco-editor/features/contextmenu/register";
import "monaco-editor/features/cursorUndo/register";
import "monaco-editor/features/diffEditor/register";
import "monaco-editor/features/find/register";
import "monaco-editor/features/folding/register";
import "monaco-editor/features/indentation/register";
import "monaco-editor/features/iPadShowKeyboard/register";
import "monaco-editor/features/linesOperations/register";
import "monaco-editor/features/multicursor/register";
import "monaco-editor/features/readOnlyMessage/register";
import "monaco-editor/features/wordOperations/register";
// Registers every basic language; each tokenizer is its own chunk, fetched on first use.
import "monaco-editor/languages/definitions/register.all";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import { loader } from "@monaco-editor/react";
import { json, jsonConfiguration, toml, tomlConfiguration } from "@/components/monaco/languages";

globalThis.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco: monaco as never });

monaco.languages.register({ id: "json", extensions: [".json", ".jsonc", ".json5", ".webmanifest", ".har"], filenames: [".babelrc", ".eslintrc", ".prettierrc", "composer.lock"], aliases: ["JSON"], mimetypes: ["application/json"] });
monaco.languages.setMonarchTokensProvider("json", json);
monaco.languages.setLanguageConfiguration("json", jsonConfiguration);
monaco.languages.register({ id: "toml", extensions: [".toml"], filenames: ["Cargo.lock", "Pipfile", "poetry.lock"], aliases: ["TOML"] });
monaco.languages.setMonarchTokensProvider("toml", toml);
monaco.languages.setLanguageConfiguration("toml", tomlConfiguration);
// Extra names for languages Monaco already knows. Registering an id again merges these in.
monaco.languages.register({ id: "shell", extensions: [".zsh", ".ksh", ".env", ".envrc"], filenames: [".bashrc", ".zshrc", ".profile", ".bash_profile", ".env", ".envrc"] });
monaco.languages.register({ id: "dockerfile", filenames: ["Containerfile"], filenamePatterns: ["Dockerfile.*", "*.Dockerfile", "Containerfile.*"] });
monaco.languages.register({ id: "ini", extensions: [".cfg", ".conf"], filenames: [".npmrc"] });
monaco.languages.register({ id: "yaml", filenames: [".clang-format"] });

void document.fonts?.load('14px "Geist Mono"').then(() => monaco.editor.remeasureFonts(), () => {});

export interface CodeLanguage {
  id: string;
  name: string;
}

const plainText: CodeLanguage = { id: "plaintext", name: "Plain text" };

function globToRegExp(pattern: string) {
  return new RegExp(`^${pattern.toLowerCase().replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`);
}

/** Matches a filename against Monaco's registered languages: exact filenames, then
 * filename patterns, then the longest matching extension. */
export function languageFor(filename: string): CodeLanguage {
  const base = filename.trim().split("/").pop()?.toLowerCase() ?? "";
  if (!base) return plainText;
  const all = monaco.languages.getLanguages().filter((language) => language.id !== "plaintext");
  const describe = (language: monaco.languages.ILanguageExtensionPoint) => ({ id: language.id, name: language.aliases?.[0] ?? language.id });
  const byName = all.find((language) => language.filenames?.some((name) => name.toLowerCase() === base));
  if (byName) return describe(byName);
  const byPattern = all.find((language) => language.filenamePatterns?.some((pattern) => globToRegExp(pattern).test(base)));
  if (byPattern) return describe(byPattern);
  let best: monaco.languages.ILanguageExtensionPoint | undefined;
  let length = 0;
  for (const language of all) {
    for (const extension of language.extensions ?? []) {
      const ext = extension.toLowerCase();
      if (base.endsWith(ext) && ext.length > length) {
        best = language;
        length = ext.length;
      }
    }
  }
  return best ? describe(best) : plainText;
}

export { monaco };
