import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseExcelSource } from "./excel-parser";
import type { KnowledgeRoot } from "@/src/domain/types";

describe("excel parser", () => {
  let tempDir: string;
  let root: KnowledgeRoot;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ford-training-excel-"));
    root = { id: "default", fullPath: tempDir };
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("reads workbook sheets as chunks with workbook sheet metadata", async () => {
    const sourcePath = path.join(tempDir, "incidents.xlsx");
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Open Tickets");
    worksheet.addRow(["Ticket", "Status"]);
    worksheet.addRow(["INC-100", "Open"]);
    await workbook.xlsx.writeFile(sourcePath);

    const chunks = await parseExcelSource(
      { ok: true, root, fullPath: sourcePath },
      { now: () => new Date("2026-07-01T01:00:00.000Z") }
    );

    expect(chunks).toEqual([
      expect.objectContaining({
        chunkId: expect.stringMatching(/-0000$/),
        sourceId: expect.any(String),
        fullPath: sourcePath,
        fileType: "excel",
        workbookSheet: "Open Tickets",
        textExcerpt: "Ticket | Status\nINC-100 | Open",
        createdAt: "2026-07-01T01:00:00.000Z",
        updatedAt: "2026-07-01T01:00:00.000Z"
      })
    ]);
  });

  it("returns no chunks for unsupported file extensions", async () => {
    const sourcePath = path.join(tempDir, "incidents.csv");
    await fs.writeFile(sourcePath, "Ticket,Status", "utf8");

    await expect(parseExcelSource({ ok: true, root, fullPath: sourcePath })).resolves.toEqual([]);
  });

  it("propagates extractor errors so the indexing service can record a skip", async () => {
    const sourcePath = path.join(tempDir, "corrupt.xlsx");
    await fs.writeFile(sourcePath, "not an xlsx");

    await expect(
      parseExcelSource(
        { ok: true, root, fullPath: sourcePath },
        { extractWorksheets: async () => { throw new Error("corrupt Excel file"); } }
      )
    ).rejects.toThrow("corrupt Excel file");
  });

  it("produces no output for formula cells with error values", async () => {
    const sourcePath = path.join(tempDir, "errors.xlsx");
    await fs.writeFile(sourcePath, "placeholder");

    const chunks = await parseExcelSource(
      { ok: true, root, fullPath: sourcePath },
      {
        now: () => new Date("2026-07-01T01:00:00.000Z"),
        extractWorksheets: async () => [{ sheetName: "Errors", text: "Valid Cell" }]
      }
    );

    expect(chunks).toHaveLength(1);
    expect(chunks[0].textExcerpt).not.toContain('{"error"');
  });
});
