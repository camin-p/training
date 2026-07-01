import path from "node:path";
import ExcelJS from "exceljs";
import type { GuardedKnowledgePath, SourceChunk } from "@/src/domain/types";
import { createTextChunks } from "./parser-utils";

const EXCEL_EXTENSIONS = new Set([".xlsx", ".xlsm"]);

type WorksheetText = {
  sheetName: string;
  text: string;
};

type ParseExcelOptions = {
  now?: () => Date;
  maxChunkLength?: number;
  extractWorksheets?: (fullPath: string) => Promise<WorksheetText[]>;
};

export async function parseExcelSource(source: Extract<GuardedKnowledgePath, { ok: true }>, options: ParseExcelOptions = {}): Promise<SourceChunk[]> {
  if (!EXCEL_EXTENSIONS.has(path.extname(source.fullPath).toLowerCase())) {
    return [];
  }

  const worksheets = await (options.extractWorksheets ?? extractExcelWorksheets)(source.fullPath);
  let offset = 0;
  const chunks: SourceChunk[] = [];

  for (const worksheet of worksheets) {
    const worksheetChunks = createTextChunks({
      fullPath: source.fullPath,
      fileType: "excel",
      text: worksheet.text,
      workbookSheet: worksheet.sheetName,
      now: options.now,
      maxChunkLength: options.maxChunkLength,
      chunkOrdinalOffset: offset
    });
    offset += worksheetChunks.length;
    chunks.push(...worksheetChunks);
  }

  return chunks;
}

async function extractExcelWorksheets(fullPath: string): Promise<WorksheetText[]> {
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.readFile(fullPath);
  } catch (err) {
    throw new Error(`Failed to read Excel file "${fullPath}": ${err instanceof Error ? err.message : String(err)}`);
  }

  return workbook.worksheets.map((worksheet) => ({
    sheetName: worksheet.name,
    text: worksheetToText(worksheet)
  }));
}

function worksheetToText(worksheet: ExcelJS.Worksheet): string {
  const rows: string[] = [];

  worksheet.eachRow({ includeEmpty: false }, (row) => {
    const cells = Array.isArray(row.values) ? row.values.slice(1) : [];
    const rowText = cells.map(cellValueToText).filter(Boolean).join(" | ");

    if (rowText.length > 0) {
      rows.push(rowText);
    }
  });

  return rows.join("\n");
}

function cellValueToText(value: ExcelJS.CellValue | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "object") {
    if ("text" in value && typeof value.text === "string") {
      return value.text;
    }

    if ("error" in value) {
      return "";
    }

    if ("result" in value) {
      return cellValueToText(value.result as ExcelJS.CellValue);
    }

    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text).join("");
    }

    return JSON.stringify(value);
  }

  return String(value);
}
