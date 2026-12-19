import type { ScopedLog } from "./diagnostics.js";
/** A file attached to a request, as saved in the session's attachments folder. */
export interface SavedAttachment {
    name: string;
    mimeType: string;
    path: string;
}
/** Characters of attached text that go inside one request; the rest stays in a text file the agent can open. */
export declare const INLINE_CHARS = 60000;
/** The text of a file (PDF, DOCX, PPTX, XLSX, or plain text), or "" when it has none that can be read. */
export declare function textOfFile(name: string, mimeType: string, bytes: Uint8Array): Promise<string>;
/** The request's text followed by the attached files: the path of each and its text. */
export declare function withAttachments(text: string, attachments: readonly SavedAttachment[], log?: ScopedLog): Promise<string>;
