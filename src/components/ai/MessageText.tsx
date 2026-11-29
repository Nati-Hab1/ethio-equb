/**
 * Renders the small Markdown subset Gemini uses (**bold**, *italic*, "* " / "- " bullet
 * lines) as React elements. No HTML is ever injected: model output is treated
 * as text, so a prompt-injected "<script>" stays inert.
 */
function inline(text: string, keyPrefix: string) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((chunk, i) => {
    const key = `${keyPrefix}-${i}`;
    if (chunk.startsWith("**") && chunk.endsWith("**") && chunk.length > 4) return <strong key={key}>{chunk.slice(2, -2)}</strong>;
    if (chunk.startsWith("*") && chunk.endsWith("*") && chunk.length > 2) return <em key={key}>{chunk.slice(1, -1)}</em>;
    return <span key={key}>{chunk}</span>;
  });
}

export default function MessageText({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  return (
    <>
      {lines.map((line, i) => {
        const bullet = /^(\s*)[*-]\s+(.*)$/.exec(line);
        if (bullet) {
          const depth = Math.min(Math.floor(bullet[1].length / 2), 3);
          return (
            <div key={i} className="flex gap-2" style={{ paddingLeft: `${depth * 1}rem` }}>
              <span aria-hidden>•</span>
              <span>{inline(bullet[2], `b${i}`)}</span>
            </div>
          );
        }
        return line.trim() === "" ? <div key={i} className="h-2" /> : <div key={i}>{inline(line, `l${i}`)}</div>;
      })}
    </>
  );
}
