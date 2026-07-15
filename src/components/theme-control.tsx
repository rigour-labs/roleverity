"use client";

import { Check, Laptop, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "@/components/theme-provider";

const options: Array<{ value: ThemePreference; label: string; help: string; icon: typeof Sun }> = [
  { value: "light", label: "Light", help: "Always use the light interface", icon: Sun },
  { value: "dark", label: "Dark", help: "Always use the dark interface", icon: Moon },
  { value: "system", label: "System", help: "Follow this device’s appearance", icon: Laptop },
];

export function ThemeControl() {
  const { preference, setPreference } = useTheme();

  return (
    <div className="theme-options" role="radiogroup" aria-label="Appearance">
      {options.map(({ value, label, help, icon: Icon }) => {
        const selected = preference === value;
        return (
          <button
            type="button"
            key={value}
            className={`theme-option${selected ? " selected" : ""}`}
            role="radio"
            aria-checked={selected}
            onClick={() => setPreference(value)}
          >
            <span className="theme-option-icon"><Icon size={17} aria-hidden="true" /></span>
            <span><strong>{label}</strong><small>{help}</small></span>
            {selected && <Check className="theme-option-check" size={16} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

export function QuickThemeToggle() {
  const { resolvedTheme, setPreference } = useTheme();
  const next = resolvedTheme === "dark" ? "light" : "dark";
  const Icon = resolvedTheme === "dark" ? Sun : Moon;
  return (
    <button
      type="button"
      className="topbar-button"
      aria-label={`Use ${next} theme`}
      title={`Use ${next} theme`}
      onClick={() => setPreference(next)}
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  );
}

export function CompactThemeControl() {
  const { preference, setPreference } = useTheme();
  return (
    <div className="theme-compact" role="radiogroup" aria-label="Color theme">
      {options.map(({ value, label, icon: Icon }) => (
        <button
          type="button"
          key={value}
          role="radio"
          aria-checked={preference === value}
          aria-label={`${label} theme`}
          title={`${label} theme`}
          onClick={() => setPreference(value)}
        >
          <Icon size={16} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
