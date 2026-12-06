import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

const ThemeToggle = ({ className = "" }) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
      aria-label={
        isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"
      }
      className={`furrow-key flex size-9 shrink-0 items-center justify-center text-ink transition-colors hover:bg-paper-3 ${className}`}
    >
      {isDark ? (
        <Sun className="size-4 text-warn" />
      ) : (
        <Moon className="size-4 text-ink-2" />
      )}
    </button>
  );
};

export default ThemeToggle;
