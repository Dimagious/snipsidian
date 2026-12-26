import type { SnipSidianSettings } from "../types";

/**
 * B-168: the groups that opted in to expanding inside code and math
 * (`settings.codeGroups`). The value comes from data.json (sync, a hand edit),
 * so anything that is not a list of texts counts as "none": the safe reading,
 * since the switch is what makes Snipsy write into code.
 */
export function readCodeGroups(settings: Pick<SnipSidianSettings, "codeGroups">): string[] {
    const stored: unknown = settings.codeGroups;
    if (!Array.isArray(stored)) return [];
    return stored.filter((group): group is string => typeof group === "string" && group !== "");
}

export function isCodeGroup(settings: Pick<SnipSidianSettings, "codeGroups">, group: string): boolean {
    return readCodeGroups(settings).includes(group);
}

/** The list with `group` switched on or off. A new array: callers assign it, and put the old one back when a save fails. */
export function withCodeGroup(
    settings: Pick<SnipSidianSettings, "codeGroups">,
    group: string,
    on: boolean,
): string[] {
    const rest = readCodeGroups(settings).filter((g) => g !== group);
    return on && group !== "" ? [...rest, group] : rest;
}
