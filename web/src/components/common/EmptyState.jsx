import "./common.css";

// Empty state: show this when a list has no items.
// Example: <EmptyState message="No categories yet" action={<Button>Add category</Button>} />
function EmptyState({ message, action }) {
  return (
    <div className="state">
      <p>{message}</p>
      {action}
    </div>
  );
}

export default EmptyState;
