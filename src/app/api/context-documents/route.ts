import { NextResponse } from "next/server";
import {
  ContextDocumentError,
  createContextDocument,
  listContextDocuments,
} from "@/lib/context-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const url = new URL(request.url);
    const onlyDeleted = url.searchParams.get("onlyDeleted") === "1";
    const documents = await listContextDocuments(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { onlyDeleted },
    );
    return NextResponse.json({ documents });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const contentType = request.headers.get("content-type") || "";

    let title = "";
    let source = "";
    let validatorName = "";
    let textContent = "";
    let uploadedFile:
      | { filename: string; mimeType: string; buffer: Buffer }
      | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      title = String(formData.get("title") || "");
      source = String(formData.get("source") || "");
      validatorName = String(formData.get("validatorName") || "");
      textContent = String(formData.get("textContent") || "");
      const fileEntry = formData.get("file");

      if (fileEntry && fileEntry instanceof File && fileEntry.size > 0) {
        const arrayBuf = await fileEntry.arrayBuffer();
        uploadedFile = {
          filename: fileEntry.name || "dokumen.txt",
          mimeType: fileEntry.type || "application/octet-stream",
          buffer: Buffer.from(arrayBuf),
        };
      }
    } else {
      const json = (await request.json().catch(() => null)) as {
        title?: string;
        source?: string;
        validatorName?: string;
        textContent?: string;
      } | null;
      if (!json) {
        throw new ContextDocumentError(
          "Format permintaan unggahan tidak dikenali.",
          400,
          "INVALID_BODY",
        );
      }
      title = json.title || "";
      source = json.source || "";
      validatorName = json.validatorName || "";
      textContent = json.textContent || "";
    }

    const doc = await createContextDocument(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      {
        title,
        source,
        validatorName,
        file: uploadedFile,
        textContent,
      },
    );

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
