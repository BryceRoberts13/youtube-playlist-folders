export interface CreateDialogShape {
  hasTitleField: boolean;
  headingText: string;
  alreadyEnhanced: boolean;
}

export function shouldInjectCreateFolderRow(shape: CreateDialogShape): boolean {
  if (shape.alreadyEnhanced) return false;
  if (!shape.hasTitleField) return false;
  const heading = shape.headingText.trim().toLowerCase();
  return heading.includes("new playlist") || heading.includes("create playlist");
}

export function findCreatedPlaylistId(
  beforeIds: Set<string>,
  after: Array<{ playlistId: string; title: string }>,
  expectedTitle: string
): string | null {
  const titleNorm = expectedTitle.trim().toLowerCase();
  const newcomers = after.filter((p) => !beforeIds.has(p.playlistId));

  const titleHit = newcomers.find((p) => p.title.trim().toLowerCase() === titleNorm);
  if (titleHit) return titleHit.playlistId;

  if (newcomers.length === 1) return newcomers[0]!.playlistId;

  const anyTitle = after.find(
    (p) => !beforeIds.has(p.playlistId) && p.title.trim().toLowerCase() === titleNorm
  );
  return anyTitle?.playlistId ?? null;
}
