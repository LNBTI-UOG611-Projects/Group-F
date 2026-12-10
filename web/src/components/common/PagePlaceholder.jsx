import Card from "./Card";
import EmptyState from "./EmptyState";

// Temporary page used until the real page is built.
function PagePlaceholder({ title }) {
  return (
    <Card title={title}>
      <EmptyState message="This page is being built." />
    </Card>
  );
}

export default PagePlaceholder;
