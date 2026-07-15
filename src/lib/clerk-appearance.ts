export const clerkAppearance = {
  theme: "simple" as const,
  variables: {
    colorPrimary: "var(--brand)",
    colorPrimaryForeground: "#ffffff",
    colorNeutral: "var(--ink)",
    colorBackground: "var(--surface-strong)",
    colorForeground: "var(--ink)",
    colorMuted: "var(--subtle)",
    colorMutedForeground: "var(--muted)",
    colorInput: "var(--input)",
    colorInputForeground: "var(--ink)",
    colorBorder: "var(--line-strong)",
    colorRing: "var(--brand)",
    fontFamily: "'Inter Variable', Inter, ui-sans-serif, system-ui, sans-serif",
    fontFamilyButtons: "'Inter Variable', Inter, ui-sans-serif, system-ui, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "clerk-root",
    card: "clerk-card",
  },
};
