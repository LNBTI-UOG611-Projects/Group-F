import "./common.css";

// One button for the whole app (DESIGN_SYSTEM §4).
// variant: "primary" | "secondary" | "danger" | "ghost"
// Example: <Button variant="secondary" onClick={save}>Save</Button>
function Button({ variant = "primary", small = false, type = "button", className = "", children, ...props }) {
  const classes = ["btn", `btn-${variant}`, small ? "btn-small" : "", className].join(" ").trim();
  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}

export default Button;
