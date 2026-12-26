export interface PendingDeepLink {
  projectId: string;
  documentId?: string | null;
  chunkId?: string | null;
  pageNumber?: number | null;
}

export interface ResolvedProjectTarget {
  documentId: string | null;
  chunkId: string | null;
  pageNumber: number;
  consumedPending: boolean;
}

export function resolveProjectLoadTarget(
  projectId: string,
  docs: readonly { id: string }[],
  pending: PendingDeepLink | null
): ResolvedProjectTarget {
  if (pending && pending.projectId === projectId) {
    const requestedDocExists =
      Boolean(pending.documentId) && docs.some((d) => d.id === pending.documentId);
    const resolvedDocId = requestedDocExists ? pending.documentId! : (docs[0]?.id ?? null);
    return {
      documentId: resolvedDocId,
      chunkId: requestedDocExists ? (pending.chunkId ?? null) : null,
      pageNumber: requestedDocExists ? Math.max(1, pending.pageNumber ?? 1) : 1,
      consumedPending: true,
    };
  }

  return {
    documentId: docs[0]?.id ?? null,
    chunkId: null,
    pageNumber: 1,
    consumedPending: false,
  };
}
