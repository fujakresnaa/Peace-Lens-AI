import "dotenv/config";
import { copyFile, rm } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, withRlsContext } from "@/db";
import {
  cases,
  modelRoutingConfigs,
  modelUsageLogs,
  organizations,
  users,
} from "@/db/schema";
import { createRedactedCase, runCaseAnalysis } from "@/lib/case-service";
import { updateModelRouteConfig } from "@/lib/model-routing";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Fallback Model LiteLLM & Pengaturan Admin Model (UC-09)", () => {
  let mockLiteLlmServer: http.Server;
  let mockBaseUrl: string;
  let orgId: string;
  let adminId: string;
  let createdCaseId = "";
  let initialRouteSnapshot:
    | { primaryModel: string; fallbackOrder: string[] }
    | null = null;
  const tempLiteLlmConfig = path.join(
    process.cwd(),
    "litellm",
    "config.test.yaml",
  );

  beforeAll(async () => {
    await copyFile(
      path.join(process.cwd(), "litellm", "config.yaml"),
      tempLiteLlmConfig,
    );

    const [bersinergi] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "bersinergi"))
      .limit(1);
    orgId = bersinergi.id;

    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(1);
    adminId = admin.id;

    const [existingRoute] = await db
      .select()
      .from(modelRoutingConfigs)
      .where(eq(modelRoutingConfigs.aliasName, "analysis-model"))
      .limit(1);
    if (existingRoute) {
      initialRouteSnapshot = {
        primaryModel: existingRoute.primaryModel,
        fallbackOrder: existingRoute.fallbackOrder,
      };
    }

    mockLiteLlmServer = http.createServer((req, res) => {
      if (req.method !== "POST" || req.url !== "/v1/chat/completions") {
        res.statusCode = 404;
        res.end();
        return;
      }

      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("x-litellm-attempted-fallbacks", "true");
      res.setHeader("x-litellm-model-id", "groq/openai/gpt-oss-120b");
      res.end(
        JSON.stringify({
          id: "chatcmpl_fallback_01",
          model: "groq/openai/gpt-oss-120b",
          usage: {
            prompt_tokens: 180,
            completion_tokens: 100,
            total_tokens: 280,
          },
          choices: [
            {
              message: {
                role: "assistant",
                content: JSON.stringify({
                  narrative_type: "Disinformasi lokal",
                  target_groups: ["Warga Cirebon"],
                  manipulation_techniques: ["Generalisasi"],
                  risk_level: "sedang",
                  nve_indication: false,
                  nve_notes: "Tidak ada ajakan kekerasan",
                  should_respond: "perlu",
                  recommendation_reason: "Klarifikasi singkat berbasis fakta.",
                }),
              },
            },
          ],
        }),
      );
    });

    await new Promise<void>((resolve) => {
      mockLiteLlmServer.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = mockLiteLlmServer.address() as { port: number };
    mockBaseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (createdCaseId) {
      await withRlsContext(
        { organizationId: orgId, userId: adminId, role: "admin" },
        async (tx) => {
          await tx.delete(cases).where(eq(cases.id, createdCaseId));
        },
      );
    }
    if (initialRouteSnapshot) {
      await db
        .update(modelRoutingConfigs)
        .set(initialRouteSnapshot)
        .where(eq(modelRoutingConfigs.aliasName, "analysis-model"));
    }
    await rm(tempLiteLlmConfig, { force: true });
    await new Promise<void>((resolve) => mockLiteLlmServer.close(() => resolve()));
  });

  it("mencatat status fallback_success saat LiteLLM beralih ke cadangan dan menyimpan perubahan urutan model", async () => {
    const ctx = { organizationId: orgId, userId: adminId, role: "admin" };

    // 1. Admin ubah model utama dan urutan cadangan tanpa edit kode
    const routeUpdate = await updateModelRouteConfig(ctx, {
      aliasName: "analysis-model",
      primaryModel: "primary-gemini-flash-lite",
      fallbackOrder: [
        "fallback-openrouter-gemma",
        "fallback-groq-oss",
      ],
      configPath: tempLiteLlmConfig,
    });
    expect(routeUpdate.syncedConfigFile).toBe(true);
    expect(routeUpdate.route.fallbackOrder).toEqual([
      "fallback-openrouter-gemma",
      "fallback-groq-oss",
    ]);

    // 2. Jalankan analisis saat LiteLLM menandakan fallback dipakai
    const created = await createRedactedCase(ctx, {
      title: "Uji pencatatan fallback model",
      sourcePlatform: "x",
      rawText: "Klaim sepihak tanpa rujukan di media sosial Cirebon.",
    });
    createdCaseId = created.id;

    await runCaseAnalysis(ctx, {
      caseId: created.id,
      liteLlmOverrides: {
        baseUrl: mockBaseUrl,
        masterKey: "test-litellm-key",
      },
    });

    await withRlsContext(ctx, async (tx) => {
      const logs = await tx
        .select()
        .from(modelUsageLogs)
        .where(eq(modelUsageLogs.caseId, created.id));
      expect(logs).toHaveLength(1);
      expect(logs[0].status).toBe("fallback_success");
      expect(logs[0].actualProviderModel).toBe("groq/openai/gpt-oss-120b");
      expect(logs[0].promptTokens).toBe(180);
      expect(logs[0].completionTokens).toBe(100);
    });
  });
});
