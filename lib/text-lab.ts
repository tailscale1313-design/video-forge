export type TextOperation =
  | "rewrite"
  | "fix"
  | "base64-decode"
  | "base64-encode"
  | "url-decode"
  | "url-encode"
  | "json-format"
  | "rot13";

export type OutputFormat = "txt" | "md" | "json" | "srt";

export const operationLabels: Record<TextOperation, string> = {
  rewrite: "Rewrite",
  fix: "Fix & clean",
  "base64-decode": "Decode Base64",
  "base64-encode": "Encode Base64",
  "url-decode": "Decode URL",
  "url-encode": "Encode URL",
  "json-format": "Format JSON",
  rot13: "ROT13",
};

export const formatLabels: Record<OutputFormat, string> = {
  txt: "TXT",
  md: "MARKDOWN",
  json: "JSON",
  srt: "SRT",
};

const base64Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decodeBase64(value: string) {
  const normalized = value.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (!normalized || normalized.length % 4 === 1 || /[^A-Za-z0-9+/=]/.test(normalized)) {
    throw new Error("That does not look like valid Base64 text.");
  }

  const bytes: number[] = [];
  for (let index = 0; index < normalized.length; index += 4) {
    const a = base64Alphabet.indexOf(normalized[index] ?? "A");
    const b = base64Alphabet.indexOf(normalized[index + 1] ?? "A");
    const cChar = normalized[index + 2] ?? "=";
    const dChar = normalized[index + 3] ?? "=";
    const c = cChar === "=" ? 0 : base64Alphabet.indexOf(cChar);
    const d = dChar === "=" ? 0 : base64Alphabet.indexOf(dChar);
    if (a < 0 || b < 0 || c < 0 || d < 0) throw new Error("Invalid Base64 character.");
    bytes.push((a << 2) | (b >> 4));
    if (cChar !== "=") bytes.push(((b & 15) << 4) | (c >> 2));
    if (dChar !== "=") bytes.push(((c & 3) << 6) | d);
  }

  try {
    return decodeURIComponent(
      bytes.map((byte) => `%${byte.toString(16).padStart(2, "0")}`).join(""),
    );
  } catch {
    return String.fromCharCode(...bytes);
  }
}

function encodeBase64(value: string) {
  const bytes = unescape(encodeURIComponent(value));
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes.charCodeAt(index);
    const hasSecond = index + 1 < bytes.length;
    const hasThird = index + 2 < bytes.length;
    const second = hasSecond ? bytes.charCodeAt(index + 1) : 0;
    const third = hasThird ? bytes.charCodeAt(index + 2) : 0;
    const triplet = (first << 16) | (second << 8) | third;
    output += base64Alphabet[(triplet >> 18) & 63];
    output += base64Alphabet[(triplet >> 12) & 63];
    output += hasSecond ? base64Alphabet[(triplet >> 6) & 63] : "=";
    output += hasThird ? base64Alphabet[triplet & 63] : "=";
  }
  return output;
}

function rot13(value: string) {
  return value.replace(/[a-z]/gi, (letter) => {
    const base = letter <= "Z" ? 65 : 97;
    return String.fromCharCode(((letter.charCodeAt(0) - base + 13) % 26) + base);
  });
}

function cleanText(value: string) {
  return value
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function formatJson(value: string) {
  const parsed = JSON.parse(value);
  return JSON.stringify(parsed, null, 2);
}

export function runDeterministicOperation(operation: TextOperation, source: string) {
  switch (operation) {
    case "base64-decode":
      return decodeBase64(source);
    case "base64-encode":
      return encodeBase64(source);
    case "url-decode":
      return decodeURIComponent(source);
    case "url-encode":
      return encodeURIComponent(source);
    case "json-format":
      return formatJson(source);
    case "rot13":
      return rot13(source);
    case "fix":
      return cleanText(source);
    case "rewrite":
      return source;
  }
}

export function formatOutput(value: string, format: OutputFormat) {
  if (format === "json") {
    try {
      return JSON.stringify({ result: value }, null, 2);
    } catch {
      return JSON.stringify({ result: value });
    }
  }
  if (format === "md") return `# VideoForge output\n\n${value}`;
  if (format === "srt") return `1\n00:00:00,000 --> 00:00:05,000\n${value}`;
  return value;
}

export function getFileName(operation: TextOperation, format: OutputFormat) {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return `videoforge-${operation}-${stamp}.${format}`;
}
