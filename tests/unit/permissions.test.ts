import { describe, expect, it } from "vitest";
import {
  canRestoreCase,
  canRestoreContextDocument,
  canSoftDeleteCase,
  canSoftDeleteContextDocument,
} from "@/lib/permissions";

describe("RBAC Soft Delete & Restore Permissions", () => {
  it("mengatur izin hapus/pulihkan kasus per peran", () => {
    expect(
      canSoftDeleteCase({
        role: "admin",
        userId: "u-admin",
        caseCreatedBy: "u-other",
      }),
    ).toBe(true);
    expect(
      canSoftDeleteCase({
        role: "editor",
        userId: "u-editor",
        caseCreatedBy: "u-editor",
      }),
    ).toBe(true);
    expect(
      canSoftDeleteCase({
        role: "editor",
        userId: "u-editor",
        caseCreatedBy: "u-other",
      }),
    ).toBe(false);
    expect(
      canSoftDeleteCase({
        role: "reviewer",
        userId: "u-rev",
        caseCreatedBy: "u-rev",
      }),
    ).toBe(false);

    expect(
      canRestoreCase({
        role: "admin",
        userId: "u-admin",
        caseCreatedBy: "u-other",
      }),
    ).toBe(true);
    expect(
      canRestoreCase({
        role: "editor",
        userId: "u-editor",
        caseCreatedBy: "u-other",
      }),
    ).toBe(false);
    expect(
      canRestoreCase({
        role: "reviewer",
        userId: "u-rev",
        caseCreatedBy: "u-rev",
      }),
    ).toBe(false);
  });

  it("mengatur izin hapus/pulihkan dokumen pustaka RAG lintas LSM", () => {
    expect(
      canSoftDeleteContextDocument({
        role: "admin",
        userId: "u-admin",
        userOrganizationId: "org-a",
        docOrganizationId: "org-b",
        docUploadedBy: "u-b",
        docStatus: "draft",
      }),
    ).toBe(false);
    expect(
      canSoftDeleteContextDocument({
        role: "reviewer",
        userId: "u-rev",
        userOrganizationId: "org-a",
        docOrganizationId: "org-a",
        docUploadedBy: "u-other",
        docStatus: "validated",
      }),
    ).toBe(true);
    expect(
      canSoftDeleteContextDocument({
        role: "editor",
        userId: "u-ed",
        userOrganizationId: "org-a",
        docOrganizationId: "org-a",
        docUploadedBy: "u-ed",
        docStatus: "draft",
      }),
    ).toBe(true);
    expect(
      canSoftDeleteContextDocument({
        role: "editor",
        userId: "u-ed",
        userOrganizationId: "org-a",
        docOrganizationId: "org-a",
        docUploadedBy: "u-ed",
        docStatus: "validated",
      }),
    ).toBe(false);
    expect(
      canRestoreContextDocument({
        role: "editor",
        userOrganizationId: "org-a",
        docOrganizationId: "org-a",
      }),
    ).toBe(false);
    expect(
      canRestoreContextDocument({
        role: "reviewer",
        userOrganizationId: "org-a",
        docOrganizationId: "org-a",
      }),
    ).toBe(true);
  });
});
