// Common additions to the runtime: attached files, and native actions put to the application. Run: node --test
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import { describe, expect, it } from "./vitest-shim.mjs";
import { setup, connectedAccount, textOf } from "./helpers.mjs";
import "../../src/package/package.js";
import { INLINE_CHARS, textOfFile, withAttachments } from "../../src/ai/runtime/attachments.js";
import { nativeAction } from "../../src/ai/runtime/providers/claude/adapter.js";

describe("attached files", () => {
    it("are saved for the agent, listed after the request, and leave the request's words unchanged", async () => {
        const { ai, events } = await setup();
        const account = await connectedAccount(ai);
        const session = await ai.openSession({ accountId: account.id, documentId: "d" });
        const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
        const result = await session.send("olá", { requestId: "r", attachments: [{ name: "../figura 1.png", mimeType: "image/png", data: png }, { name: "notas.md", data: Buffer.from("# Notas") }] });
        expect(result.status).toBe("completed");
        expect(textOf(events, "r")).toContain("Echo: olá");
        // The paths are in the session's attachments folder, with safe names.
        const paths = [...session.lastAttachmentsForTest].map((a) => a.path);
        expect(paths.length).toBe(2);
        expect(paths[0]).toMatch(/attachments[\\/]r[\\/]figura 1\.png$/);
        expect(await readFile(paths[0])).toEqual(png);
        expect(await readFile(paths[1], "utf8")).toBe("# Notas");
    });
});

/** A ZIP with these text parts. */
function zip(parts) {
    const locals = [], central = [];
    let offset = 0;
    for (const [name, text] of Object.entries(parts)) {
        const data = Buffer.from(text), packed = deflateRawSync(data), label = Buffer.from(name);
        const sizes = Buffer.alloc(12);
        sizes.writeUInt32LE(crc32(data), 0); sizes.writeUInt32LE(packed.length, 4); sizes.writeUInt32LE(data.length, 8);
        const local = Buffer.alloc(30), entry = Buffer.alloc(46);
        local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); sizes.copy(local, 14); local.writeUInt16LE(label.length, 26);
        entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); sizes.copy(entry, 16); entry.writeUInt16LE(label.length, 28); entry.writeUInt32LE(offset, 42);
        locals.push(local, label, packed); central.push(entry, label);
        offset += 30 + label.length + packed.length;
    }
    const directory = Buffer.concat(central), end = Buffer.alloc(22), count = Object.keys(parts).length;
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, directory, end]);
}
/** A PDF of one page, with this text (or none). */
function pdf(text) {
    const draw = text ? `BT /F1 12 Tf 20 100 Td (${text}) Tj ET` : "";
    const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>", `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
    let out = "%PDF-1.4\n";
    const at = objects.map((o, i) => { const start = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return start; });
    const xref = out.length;
    out += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Buffer.from(out, "latin1");
}
const rels = (...list) => `<Relationships>${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/>`).join("")}</Relationships>`;

describe("the text of attached files", () => {
    it("comes from PDFs, and is empty for a PDF without text", async () => {
        expect(await textOfFile("a.pdf", "application/pdf", pdf("Alan Turing 1936"))).toBe("[Page 1]\nAlan Turing 1936");
        expect(await textOfFile("a.pdf", "application/pdf", pdf(""))).toBe("");
    });
    it("comes from Word, PowerPoint (slides in order, with notes) and Excel", async () => {
        const docx = zip({ "word/document.xml": "<w:body><w:p><w:r><w:t>Um &amp; dois</w:t><w:tab/><w:t xml:space=\"preserve\"> fim</w:t></w:r></w:p><w:p><w:r><w:t>Três</w:t></w:r></w:p></w:body>" });
        expect(await textOfFile("a.docx", "", docx)).toBe("Um & dois\t fim\nTrês");
        const pptx = zip({
            "ppt/presentation.xml": '<p:sldIdLst><p:sldId id="256" r:id="r2"/><p:sldId id="257" r:id="r1"/></p:sldIdLst>',
            "ppt/_rels/presentation.xml.rels": rels(["r1", "slide", "slides/slide1.xml"], ["r2", "slide", "slides/slide2.xml"]),
            "ppt/slides/slide1.xml": "<a:p><a:r><a:t>Segundo</a:t></a:r></a:p>",
            "ppt/slides/slide2.xml": "<a:p><a:r><a:t>Primeiro</a:t></a:r></a:p>",
            "ppt/slides/_rels/slide2.xml.rels": rels(["r1", "notesSlide", "../notesSlides/notesSlide1.xml"]),
            "ppt/notesSlides/notesSlide1.xml": "<a:p><a:r><a:t>Nota</a:t></a:r></a:p>",
        });
        expect(await textOfFile("a.pptx", "", pptx)).toBe("[Slide 1]\nPrimeiro\n[Notes]\nNota\n\n[Slide 2]\nSegundo");
        const xlsx = zip({
            "xl/workbook.xml": '<sheets><sheet name="Notas" sheetId="1" r:id="r1"/></sheets>',
            "xl/_rels/workbook.xml.rels": rels(["r1", "worksheet", "worksheets/sheet1.xml"]),
            "xl/sharedStrings.xml": "<sst><si><t>Ana</t></si></sst>",
            "xl/worksheets/sheet1.xml": '<sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="1"/><c r="C1"><v>9.5</v></c></row></sheetData>',
        });
        expect(await textOfFile("a.xlsx", "", xlsx)).toBe("[Sheet Notas]\nA1: Ana\tC1: 9.5");
    });
    it("goes with the request: whole when it fits, else with a text file beside; a damaged file never stops the request", async () => {
        const dir = await mkdtemp(join(tmpdir(), "edukors-attachments-"));
        const save = async (name, mimeType, data) => { const path = join(dir, name); await writeFile(path, data); return { name, mimeType, path }; };
        const long = "a".repeat(INLINE_CHARS + 10);
        const sent = await withAttachments("olá", [await save("t.pdf", "application/pdf", pdf("Turing")), await save("ruim.pdf", "application/pdf", Buffer.from("%PDF-nada")), await save("f.png", "image/png", Buffer.from([1])), await save("longo.txt", "text/plain", long)]);
        expect(sent).toContain('<attached-text file="t.pdf">\n[Page 1]\nTuring\n</attached-text>');
        expect(sent).toMatch(/ruim\.pdf\n  \(No text could be extracted/);
        expect(sent).toContain(`- f.png (image/png): ${join(dir, "f.png")}\n- longo.txt`);
        expect(sent.length < INLINE_CHARS + 2000).toBe(true);
        expect(await readFile(join(dir, "longo.txt.txt"), "utf8")).toBe(long);
        expect(await withAttachments("olá", [])).toBe("olá");
    });
});

describe("native actions", () => {
    const workspace = { dir: "/w/deck", readDirs: [], protectedPaths: [], web: true, shell: true };
    it("describes commands and file changes, and nothing for reading or the web", () => {
        expect(nativeAction(workspace, "Bash", { command: "ls -la", description: "List" })).toEqual({ action: "command", tool: "Bash", command: "ls -la", description: "List" });
        expect(nativeAction(workspace, "Edit", { file_path: "notes.md" })).toMatchObject({ action: "edit", path: "/w/deck/notes.md", relativePath: "notes.md" });
        expect(nativeAction(workspace, "Write", { file_path: "/w/deck/new-file-that-does-not-exist.md" })).toMatchObject({ action: "create" });
        expect(nativeAction(workspace, "Read", { file_path: "notes.md" })).toBe(null);
        expect(nativeAction(workspace, "WebSearch", { query: "x" })).toBe(null);
    });
    it("are put to the application's authorizer, which decides", async () => {
        const asked = [];
        const { ai } = await setup();
        const account = await connectedAccount(ai);
        const session = await ai.openSession({ accountId: account.id, documentId: "d", authorize: (request) => (asked.push(request), request.command === "rm -rf x" ? { allow: false, message: "No." } : { allow: true }) });
        const turn = session.newTurn("t");
        session.turn = turn;
        const sink = session.sinkFor(turn);
        expect(await sink.authorizeNative({ action: "command", tool: "Bash", command: "ls" })).toEqual({ allow: true });
        expect(await sink.authorizeNative({ action: "command", tool: "Bash", command: "rm -rf x" })).toEqual({ allow: false, message: "No." });
        expect(asked.map((r) => [r.kind, r.command, r.requestId])).toEqual([["native", "ls", "t"], ["native", "rm -rf x", "t"]]);
        // The turn was made by hand: end it, so the session can close.
        session.finish(turn, "completed");
    });
});
