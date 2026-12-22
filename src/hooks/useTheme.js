import { useEffect, useState } from "react";

// Dark/light theme, persisted in localStorage and applied as
// data-theme on <html> so CSS custom properties switch palettes.
export function useTheme() {
  const [theme, setTheme] = useState(
    () => localStorage.getItem("spliteasy-theme") || "light"
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("spliteasy-theme", theme);
  }, [theme]);
  return [theme, () => setTheme(theme === "dark" ? "light" : "dark")];
}

