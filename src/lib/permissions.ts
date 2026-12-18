export function canSoftDeleteCase(params: {
  role?: string | null;
  userId: string;
  caseCreatedBy: string;
}): boolean {
  if (params.role === "admin") return true;
  if (params.role === "editor") {
    return Boolean(params.userId) && params.caseCreatedBy === params.userId;
  }
  return false;
}

export function canRestoreCase(params: {
  role?: string | null;
  userId: string;
  caseCreatedBy: string;
}): boolean {
  if (params.role === "admin") return true;
  if (params.role === "editor") {
    return Boolean(params.userId) && params.caseCreatedBy === params.userId;
  }
  return false;
}

export function canViewDeletedCases(role?: string | null): boolean {
  return role === "admin" || role === "editor";
}

export function canSoftDeleteContextDocument(params: {
  role?: string | null;
  userId: string;
  userOrganizationId: string;
  docOrganizationId: string;
  docUploadedBy: string;
  docStatus: "draft" | "validated";
}): boolean {
  if (params.userOrganizationId !== params.docOrganizationId) return false;
  if (params.role === "admin" || params.role === "reviewer") return true;
  if (params.role === "editor") {
    return (
      Boolean(params.userId) &&
      params.docUploadedBy === params.userId &&
      params.docStatus === "draft"
    );
  }
  return false;
}

export function canRestoreContextDocument(params: {
  role?: string | null;
  userOrganizationId: string;
  docOrganizationId: string;
}): boolean {
  if (params.userOrganizationId !== params.docOrganizationId) return false;
  return params.role === "admin" || params.role === "reviewer";
}

export function canViewDeletedContextDocuments(role?: string | null): boolean {
  return role === "admin" || role === "reviewer" || role === "editor";
}
