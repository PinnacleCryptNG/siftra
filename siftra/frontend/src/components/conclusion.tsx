export function Conclusion({
  answer,
  status,
  subject,
}: {
  answer: string | null | undefined;
  status?: string;
  subject?: string | null;
}) {
  return (
    <section className="space-y-3 border border-border bg-card px-5 py-5">
      <header>
        <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-muted-foreground uppercase">
          1 · Investigation conclusion
        </p>
        <h2 className="mt-1 text-xl font-medium tracking-tight">
          {subject ? `What can be concluded about ${subject}` : "What can be concluded"}
        </h2>
      </header>
      {answer ? (
        <p className="max-w-3xl text-[15px] leading-7 whitespace-pre-wrap text-foreground">
          {answer}
        </p>
      ) : (
        <p className="text-[13px] text-muted-foreground">
          The backend did not return a conclusion. No substitute text is shown.
        </p>
      )}
      {status ? (
        <p className="font-mono text-[11px] text-muted-foreground">
          Investigation status: {status}
        </p>
      ) : null}
    </section>
  );
}
