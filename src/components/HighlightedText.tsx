import React from 'react';
import { splitTextByHighlights } from '../utils/highlights';

interface HighlightedTextProps {
  text: string;
  className?: string;
}

/**
 * Safely renders English, Hindi, and Gujarati meeting text with key business
 * action words (cost, decision making, finance, accounts, sales, stock,
 * critical, escalate) emphasized in bold without raw HTML injection.
 */
export const HighlightedText: React.FC<HighlightedTextProps> = ({ text, className }) => {
  const parts = splitTextByHighlights(text);

  return (
    <span className={className}>
      {parts.map((part, idx) =>
        part.highlight ? (
          <strong
            key={idx}
            className={
              part.category === 'critical' || part.category === 'escalate'
                ? 'font-bold text-ink underline decoration-warn/70 decoration-2 underline-offset-2'
                : 'font-bold text-ink'
            }
          >
            {part.text}
          </strong>
        ) : (
          <React.Fragment key={idx}>{part.text}</React.Fragment>
        )
      )}
    </span>
  );
};
