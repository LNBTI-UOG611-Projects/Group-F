import "./common.css";

// Text input with a label above it and an error message under it.
// Example: <Input id="name" label="Name" value={name} onChange={(e) => setName(e.target.value)} error={nameError} />
function Input({ id, label, error, ...props }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={error ? "true" : undefined} {...props} />
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

export default Input;
