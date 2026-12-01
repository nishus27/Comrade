export function ScreenHeading({ title }) {
  return (
    <header className="page-header">
      <h1 id="page-title" tabIndex={-1}>
        {title}
      </h1>
    </header>
  );
}
