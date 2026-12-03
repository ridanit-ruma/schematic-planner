import { useCallback, useState } from 'react';

import { storage } from '@/lib/api';
import { uploadProblem } from './attachments';

/** Storing files into a plan, and how many are still on their way. */
export function useUploads(planId: string) {
  const [uploading, setUploading] = useState(0);

  /** Stores files one after another, in the order given; stops at the first refusal. */
  const upload = useCallback(
    async (files: readonly File[]) => {
      setUploading((count) => count + files.length);
      try {
        const stored = [];
        for (const file of files) {
          stored.push(await storage.upload(planId, file));
          setUploading((count) => count - 1);
        }
        return stored;
      } catch (cause) {
        throw uploadProblem(cause);
      } finally {
        setUploading(0);
      }
    },
    [planId],
  );

  return { uploading, upload };
}
