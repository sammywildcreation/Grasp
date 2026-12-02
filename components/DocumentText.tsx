import { parsePageText } from "@/lib/document-text";

/**
 * Extracted page text, given its shape back.
 *
 * Headings take Card title, body takes Body, and bullets get a marker and room
 * to breathe. Only what the extraction genuinely recovers is used — the parser
 * biases towards paragraph, so a missed heading is far likelier than a
 * sentence wrongly promoted into one.
 */
export function DocumentText({ text, headings }: { text: string; headings?: number[] | null }) {
  const blocks = parsePageText(text, headings);

  if (blocks.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {blocks.map((block, i) => {
        if (block.type === "heading") {
          return (
            <h3
              key={i}
              className="mt-2 text-card-title text-text-strong-950 first:mt-0"
            >
              {block.text}
            </h3>
          );
        }

        if (block.type === "rule") {
          // The source drew a separator here, so it gets a real one. Printing
          // forty equals signs would be noise carrying none of the meaning it
          // had in a plain-text original.
          return (
            <hr key={i} className="my-2 border-stroke-soft-200" />
          );
        }

        if (block.type === "bullets") {
          return (
            <ul key={i} className="flex flex-col gap-2 pl-1">
              {block.items.map((item, j) => (
                <li key={j} className="flex gap-3 text-body text-text-sub-600">
                  <span
                    aria-hidden="true"
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-text-soft-400"
                  />
                  <span className="min-w-0">{item}</span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={i} className="text-body text-text-sub-600">
            {block.text}
          </p>
        );
      })}
    </div>
  );
}
