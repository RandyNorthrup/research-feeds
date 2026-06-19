'use client';

import { useRef, useState } from 'react';

type KeywordFallbackToggleProps = {
  enabled: boolean;
};

export function KeywordFallbackToggle({ enabled }: KeywordFallbackToggleProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <form
      ref={formRef}
      className="classification-toggle"
      action="/api/preferences/settings"
      method="post"
      onSubmit={() => setIsSubmitting(true)}
    >
      <input type="hidden" name="intent" value="update-classification" />
      <input type="hidden" name="returnView" value="settings" />
      <input type="hidden" name="keywordPillarFallbackEnabled" value="false" />
      <label className="check-row check-row--autosave" htmlFor="keywordPillarFallbackEnabled">
        <input
          defaultChecked={enabled}
          disabled={isSubmitting}
          id="keywordPillarFallbackEnabled"
          name="keywordPillarFallbackEnabled"
          onChange={() => {
            setIsSubmitting(true);
            formRef.current?.requestSubmit();
          }}
          type="checkbox"
          value="true"
        />
        <span>Keyword fallback</span>
      </label>
    </form>
  );
}
