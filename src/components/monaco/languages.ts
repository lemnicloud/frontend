import type { languages } from "monaco-editor/editor/editor.api";

// JSON and TOML have no Monarch tokenizer in Monaco (JSON lives in its language service,
// which we leave out), so these two small ones cover highlighting.

export const json: languages.IMonarchLanguage = {
  defaultToken: "",
  tokenPostfix: ".json",
  brackets: [
    { open: "{", close: "}", token: "delimiter.bracket" },
    { open: "[", close: "]", token: "delimiter.array" },
  ],
  tokenizer: {
    root: [
      [/\s+/, ""],
      [/"(?:[^"\\]|\\.)*"(?=\s*:)/, "string.key"],
      [/"(?:[^"\\]|\\.)*"?/, "string"],
      [/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/, "number"],
      [/\b(?:true|false|null)\b/, "keyword"],
      [/\/\/.*$/, "comment"],
      [/\/\*/, "comment", "@comment"],
      [/[{}[\]]/, "@brackets"],
      [/[,:]/, "delimiter"],
    ],
    comment: [
      [/[^*/]+/, "comment"],
      [/\*\//, "comment", "@pop"],
      [/[*/]/, "comment"],
    ],
  },
};

export const jsonConfiguration: languages.LanguageConfiguration = {
  comments: { lineComment: "//", blockComment: ["/*", "*/"] },
  brackets: [["{", "}"], ["[", "]"]],
  autoClosingPairs: [
    { open: "{", close: "}", notIn: ["string"] },
    { open: "[", close: "]", notIn: ["string"] },
    { open: '"', close: '"', notIn: ["string"] },
  ],
};

export const toml: languages.IMonarchLanguage = {
  defaultToken: "",
  tokenPostfix: ".toml",
  brackets: [
    { open: "{", close: "}", token: "delimiter.bracket" },
    { open: "[", close: "]", token: "delimiter.array" },
  ],
  tokenizer: {
    root: [
      [/#.*$/, "comment"],
      [/^\s*\[\[[^\]]*\]\]/, "type"],
      [/^\s*\[[^\]]*\]/, "type"],
      [/(^\s*)([\w.-]+|"(?:[^"\\]|\\.)*"|'[^']*')(\s*)(=)/, ["", "key", "", "delimiter"]],
      [/"""/, "string", "@basic"],
      [/'''/, "string", "@literal"],
      [/"(?:[^"\\]|\\.)*"?/, "string"],
      [/'[^']*'?/, "string"],
      [/\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?/, "number"],
      [/\b(?:true|false)\b/, "keyword"],
      [/[+-]?(?:inf|nan)\b/, "number"],
      [/[+-]?(?:0x[\da-fA-F_]+|0o[0-7_]+|0b[01_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?)/, "number"],
      [/[{}[\]]/, "@brackets"],
      [/[,=.]/, "delimiter"],
    ],
    basic: [
      [/"""/, "string", "@pop"],
      [/[^"]+/, "string"],
      [/"/, "string"],
    ],
    literal: [
      [/'''/, "string", "@pop"],
      [/[^']+/, "string"],
      [/'/, "string"],
    ],
  },
};

export const tomlConfiguration: languages.LanguageConfiguration = {
  comments: { lineComment: "#" },
  brackets: [["{", "}"], ["[", "]"]],
  autoClosingPairs: [
    { open: "{", close: "}" },
    { open: "[", close: "]" },
    { open: '"', close: '"', notIn: ["string"] },
    { open: "'", close: "'", notIn: ["string"] },
  ],
};
