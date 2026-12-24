import { ArchiveItem, SyncTombstone } from '../types/hangul';
import { normalizeArchiveItem } from './archiveMatch';

export interface MergeResult {
  merged: ArchiveItem[];
  toPushToCloud: ArchiveItem[];
  toDeleteFromCloud: string[];
  conflicts: { itemId: string; localUpdatedAt: number; cloudUpdatedAt: number }[];
}

/**
 * Pure Local + Cloud merge algorithm.
 * - Matches records strictly by ID.
 * - NEVER deletes a local-only record just because cloud lacks it.
 * - Respects tombstones so offline deletions are propagated cleanly.
 * - Prefers higher currentVersion, then newer updatedAt on conflict.
 */
export function mergeLocalAndCloudArchive(
  localItems: ArchiveItem[],
  cloudItems: ArchiveItem[],
  tombstones: SyncTombstone[] = [],
  pendingUpsertIds: Set<string> = new Set()
): MergeResult {
  const tombstoneMap = new Map<string, number>();
  for (const t of tombstones) {
    tombstoneMap.set(t.id, Math.max(tombstoneMap.get(t.id) ?? 0, t.deletedAt));
  }

  const localMap = new Map<string, ArchiveItem>();
  for (const item of localItems) {
    localMap.set(item.id, normalizeArchiveItem(item));
  }

  const cloudMap = new Map<string, ArchiveItem>();
  for (const item of cloudItems) {
    cloudMap.set(item.id, normalizeArchiveItem(item));
  }

  const allIds = new Set<string>([...localMap.keys(), ...cloudMap.keys()]);
  const merged: ArchiveItem[] = [];
  const toPushToCloud: ArchiveItem[] = [];
  const toDeleteFromCloud: string[] = [];
  const conflicts: MergeResult['conflicts'] = [];

  for (const id of allIds) {
    const local = localMap.get(id);
    const cloud = cloudMap.get(id);
    const deletedAt = tombstoneMap.get(id);

    // Tombstone wins only if newer than both local and cloud updates
    if (deletedAt !== undefined) {
      const localNewer = local && local.updatedAt > deletedAt;
      const cloudNewer = cloud && cloud.updatedAt > deletedAt;
      if (!localNewer && !cloudNewer) {
        if (cloud) {
          toDeleteFromCloud.push(id);
        }
        continue;
      }
    }

    if (local && !cloud) {
      merged.push(local);
      toPushToCloud.push(local);
      continue;
    }

    if (!local && cloud) {
      merged.push(cloud);
      continue;
    }

    if (local && cloud) {
      const localVer = local.currentVersion ?? 1;
      const cloudVer = cloud.currentVersion ?? 1;

      if (local.updatedAt !== cloud.updatedAt && Math.abs(local.updatedAt - cloud.updatedAt) > 1000) {
        if (pendingUpsertIds.has(id) && local.updatedAt < cloud.updatedAt) {
          conflicts.push({
            itemId: id,
            localUpdatedAt: local.updatedAt,
            cloudUpdatedAt: cloud.updatedAt,
          });
        }
      }

      if (localVer > cloudVer || (localVer === cloudVer && local.updatedAt > cloud.updatedAt)) {
        merged.push(local);
        toPushToCloud.push(local);
      } else if (
        cloudVer > localVer ||
        (cloudVer === localVer && cloud.updatedAt > local.updatedAt)
      ) {
        merged.push(cloud);
      } else if (pendingUpsertIds.has(id)) {
        merged.push(local);
        toPushToCloud.push(local);
      } else {
        merged.push(cloud);
      }
    }
  }

  merged.sort((a, b) => b.updatedAt - a.updatedAt);
  return { merged, toPushToCloud, toDeleteFromCloud, conflicts };
}

export function computeContentHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
