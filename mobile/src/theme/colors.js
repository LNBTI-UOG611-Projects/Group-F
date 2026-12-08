// Official PCI Colombo colours (docs/DESIGN_SYSTEM.md, section 6).
// Every screen imports colours from here – never type a hex value in a screen.
export const colors = {
  primary: "#581C3D",      // Deep Burgundy: top bar, main buttons
  primaryDark: "#43142E",  // pressed buttons
  primaryLight: "#F3E8EE", // tinted backgrounds
  accent: "#B49A55",       // Muted Gold: icons, highlights (not for small text)
  secondary: "#C65B91",    // Dusty Rose: secondary elements (not for small text)
  background: "#F5F3F5",   // Soft Gray: screen background
  surface: "#FFFFFF",      // cards, inputs
  text: "#24212A",         // Dark Charcoal: main text
  textMuted: "#6E6873",    // labels, hints
  border: "#E6E1E6",
  onPrimary: "#FFFFFF",    // text on burgundy
  success: "#276B43", successBg: "#E6F4EC", // Completed
  info: "#2F62C9",    infoBg: "#E7EEFB",    // Scheduled
  warning: "#8A5A0E", warningBg: "#FCF1DD", // Pending
  danger: "#B3261E",  dangerBg: "#FBE7E6",  // Cancelled, errors
};