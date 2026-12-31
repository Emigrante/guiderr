import React from 'react';

/**
 * Shows a translated text where **text** is bold, *text* is italic and {name} is replaced by an element (a link, code, …).
 * Keeps sentences whole in the translations instead of splitting them around the markup.
 */
export const RichText: React.FC<{ text: string; values?: Record<string, React.ReactNode>; boldClassName?: string }> = ({
  text,
  values = {},
  boldClassName,
}) => {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\s](?:[^*]*[^*\s])?\*|\{\w+\})/g).filter(Boolean);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={i} className={boldClassName}>
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <em key={i}>{part.slice(1, -1)}</em>;
        const placeholder = /^\{(\w+)\}$/.exec(part);
        if (placeholder && placeholder[1] in values) return <React.Fragment key={i}>{values[placeholder[1]]}</React.Fragment>;
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </>
  );
};
