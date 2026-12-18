import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const EXPORTABLE_FILES = {
  "01-analisis.yml": "ai/workflows/01-analisis.yml",
  "02-draf.yml": "ai/workflows/02-draf.yml",
  "03-cek.yml": "ai/workflows/03-cek.yml",
  "04-autofix.yml": "ai/workflows/04-autofix.yml",
  "analisis.system.txt": "ai/prompts/analisis.system.txt",
  "draf.system.txt": "ai/prompts/draf.system.txt",
  "cek.system.txt": "ai/prompts/cek.system.txt",
  "autofix.system.txt": "ai/prompts/autofix.system.txt",
  "default-checklist.json": "ai/checklists/default-checklist.json",
  "checklist-peacelens.txt": "ai/checklists/checklist-peacelens.txt",
  "default-style.json": "ai/style-guide/default-style.json",
  "system-core-rules.json": "ai/style-guide/system-core-rules.json",
  "analysis-parameters.json": "ai/style-guide/analysis-parameters.json",
  "litellm-config.yaml": "litellm/config.yaml",
} as const;

type ExportKey = keyof typeof EXPORTABLE_FILES;

async function readExportFileContent(relPath: string): Promise<string> {
  const absPath = path.join(process.cwd(), relPath);
  try {
    return await readFile(absPath, "utf8");
  } catch (err) {
    if (relPath === "litellm/config.yaml") {
      return readFile(
        path.join(process.cwd(), "litellm-default", "config.yaml"),
        "utf8",
      );
    }
    throw err;
  }
}

export async function GET(request: Request) {
  try {
    await requireSession(["admin", "reviewer"]);
    const url = new URL(request.url);
    const fileParam = url.searchParams.get("file");

    if (fileParam && fileParam in EXPORTABLE_FILES) {
      const relPath = EXPORTABLE_FILES[fileParam as ExportKey];
      const content = await readExportFileContent(relPath);
      const contentType = fileParam.endsWith(".json")
        ? "application/json; charset=utf-8"
        : fileParam.endsWith(".yml") || fileParam.endsWith(".yaml")
          ? "text/yaml; charset=utf-8"
          : "text/plain; charset=utf-8";

      return new NextResponse(content, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Content-Disposition": `attachment; filename="${fileParam}"`,
        },
      });
    }

    const bundle: Record<string, string> = {};
    for (const relPath of Object.values(EXPORTABLE_FILES)) {
      bundle[relPath] = await readExportFileContent(relPath);
    }

    return new NextResponse(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          service: "peace-lens-ai",
          files: bundle,
        },
        null,
        2,
      ),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="peacelens-ai-config-bundle.json"`,
        },
      },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
