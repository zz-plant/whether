import { siteUrl } from "../siteUrl";

/** The two lines that put the self-updating weekly badge (`public/embed.js`) on another site.
 * Printed on /api-docs, with its options, and on /share#embed. */
export const embedSnippet = `<div data-whether-embed="brief"></div>
<script async src="${siteUrl}/embed.js"></script>`;
