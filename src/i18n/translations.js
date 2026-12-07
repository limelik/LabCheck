import { armenian } from "./armenian.js";

const placeholder = /\{(\d+)\}/g;
const numberedMessages = [
  "Complete every lab grade, attendance, and exam score for {0} student(s) before locking.",
  "Complete grades, attendance, and exam scores for {0} student(s) before locking.",
  "Difficulty must be a whole number from 1 to {0}.",
  "Grade cannot exceed {0}.",
  "Teacher assigned to {0} lab groups.",
  "The API returned an unexpected response ({0}). Is the backend running?",
].map((source) => {
  const pattern = source.split("{0}")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("(\\d+)");
  return { pattern: new RegExp(`^${pattern}$`), translation: armenian[source] };
});

function interpolate(template, values) {
  return template.replace(placeholder, (_, index) => values[index] ?? "");
}

export function createTranslator(language) {
  return (source, ...values) => {
    if (typeof source !== "string") return source;
    if (language !== "hy") return values.length ? interpolate(source, values) : source;
    if (Object.hasOwn(armenian, source)) {
      return values.length ? interpolate(armenian[source], values) : armenian[source];
    }
    if (values.length) return interpolate(source, values);

    // Server and validation messages can already include a numeric value.
    for (const { pattern, translation } of numberedMessages) {
      const match = pattern.exec(source);
      if (match) return interpolate(translation, [match[1]]);
    }
    return source;
  };
}
