import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { PreferencesContext } from "./preferences.js";
import { createTranslator } from "./translations.js";

const darkScheme = "(prefers-color-scheme: dark)";

function readPreference(key, options, fallback) {
  try {
    const value = localStorage.getItem(key);
    return options.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The preference still applies for this session when storage is unavailable.
  }
}

export default function PreferencesProvider({ children }) {
  const [language, setLanguage] = useState(() => readPreference("labcheck-language", ["en", "hy"], "en"));
  const [theme, setTheme] = useState(() => readPreference("labcheck-theme", ["system", "light", "dark"], "system"));
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(darkScheme).matches);
  const effectiveTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    const media = window.matchMedia(darkScheme);
    const update = () => setSystemDark(media.matches);
    media.addEventListener("change", update);
    update();
    return () => media.removeEventListener("change", update);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dataset.theme = effectiveTheme;
  }, [language, effectiveTheme]);

  useEffect(() => savePreference("labcheck-language", language), [language]);
  useEffect(() => savePreference("labcheck-theme", theme), [theme]);

  const t = useMemo(() => createTranslator(language), [language]);
  const value = useMemo(() => ({
    language,
    locale: language === "hy" ? "hy-AM" : "en-GB",
    setLanguage,
    theme,
    setTheme,
    t,
  }), [language, theme, t]);

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}
