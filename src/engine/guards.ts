import type { ExpandContext } from "./types";

/** B-168: the caret is in code or math, where only groups that opted in expand. Frontmatter is not such a place. */
export function isCodeContext(ctx: ExpandContext): boolean {
    return (ctx.isInCode || ctx.isInMath) && !ctx.isInFrontmatter;
}

/** Do not expand in frontmatter, nor in code or math unless the caller looked only among groups that opted in. */
export function shouldExpandHere(ctx: ExpandContext): boolean {
    if (ctx.isInFrontmatter) return false;
    if (isCodeContext(ctx)) return ctx.codeOptIn === true;
    return true;
}
