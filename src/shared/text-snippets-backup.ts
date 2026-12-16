/** Name of the copy of the original Text Snippets `data.json`. */
export const TEXT_SNIPPETS_BACKUP_BASE = "text-snippets-backup";

/** Path of backup attempt `n` (1-based) inside `dir`. */
export function textSnippetsBackupPath(dir: string, n: number): string {
    return `${dir}/${TEXT_SNIPPETS_BACKUP_BASE}${n === 1 ? "" : `-${n}`}.json`;
}
