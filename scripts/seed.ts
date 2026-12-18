import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, isNull } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import * as schema from "../src/db/schema";

interface SeedChecklistItem {
  code: string;
  category: "akurasi" | "etika" | "gedsi" | "privasi";
  title: string;
  description: string;
  sortOrder: number;
  isRequired: boolean;
}

const INITIAL_ORGS = [
  {
    slug: "bersinergi",
    name: "Bersinergi (Koordinator)",
    city: "Cirebon",
    isCoordinator: true,
  },
  {
    slug: "lsm-pelita-cirebon",
    name: "LSM Pelita Cirebon",
    city: "Cirebon",
    isCoordinator: false,
  },
  {
    slug: "lsm-suara-warga",
    name: "Perkumpulan Suara Warga Cirebon",
    city: "Cirebon",
    isCoordinator: false,
  },
  {
    slug: "lsm-setara-pantura",
    name: "Lembaga Setara Pantura",
    city: "Cirebon",
    isCoordinator: false,
  },
  {
    slug: "lsm-ruang-damai",
    name: "Komunitas Ruang Damai Cirebon",
    city: "Cirebon",
    isCoordinator: false,
  },
  {
    slug: "lsm-sahabat-inklusi",
    name: "Yayasan Sahabat Inklusi",
    city: "Cirebon",
    isCoordinator: false,
  },
];

async function upsertUserWithPassword(
  db: ReturnType<typeof drizzle<typeof schema>>,
  params: {
    id: string;
    organizationId: string;
    name: string;
    email: string;
    password: string;
    role: "admin" | "editor" | "reviewer";
  },
) {
  const existing = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, params.email))
    .limit(1);

  const hashedPassword = await hashPassword(params.password);

  if (existing.length === 0) {
    await db.insert(schema.users).values({
      id: params.id,
      organizationId: params.organizationId,
      name: params.name,
      email: params.email,
      emailVerified: true,
      role: params.role,
      isActive: true,
    });

    await db.insert(schema.accounts).values({
      id: `acc_${params.id}`,
      accountId: params.id,
      providerId: "credential",
      userId: params.id,
      password: hashedPassword,
    });
    console.log(`[seed] Akun dibuat: ${params.email} (${params.role})`);
  } else {
    console.log(`[seed] Akun sudah ada: ${params.email}`);
  }
}

async function main() {
  const ifEmptyOnly = process.argv.includes("--if-empty");
  const url = process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_MIGRATION_URL atau DATABASE_URL harus diisi");
  }

  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });

  try {
    if (ifEmptyOnly) {
      const existingOrgs = await db
        .select({ id: schema.organizations.id })
        .from(schema.organizations)
        .limit(1);
      if (existingOrgs.length > 0) {
        console.log(
          "[seed] Organisasi sudah terisi; lewati initial seed (--if-empty).",
        );
        return;
      }
    }

    // 1. Seed organisasi (Bersinergi + 5 LSM Cirebon)
    const orgMap = new Map<string, string>();
    for (const org of INITIAL_ORGS) {
      await db
        .insert(schema.organizations)
        .values(org)
        .onConflictDoNothing({ target: schema.organizations.slug });

      const [row] = await db
        .select()
        .from(schema.organizations)
        .where(eq(schema.organizations.slug, org.slug))
        .limit(1);
      if (row) orgMap.set(org.slug, row.id);
    }

    // 2. Seed pengguna awal (admin Bersinergi + contoh editor & reviewer per LSM)
    const adminPassword =
      process.env.SEED_ADMIN_PASSWORD || "GantiPasswordAdmin2026!";
    const staffPassword =
      process.env.SEED_DEFAULT_USER_PASSWORD || "GantiPasswordStaf2026!";

    const bersinergiId = orgMap.get("bersinergi")!;
    const pelitaId = orgMap.get("lsm-pelita-cirebon")!;
    const suaraId = orgMap.get("lsm-suara-warga")!;

    await upsertUserWithPassword(db, {
      id: "usr_admin_bersinergi",
      organizationId: bersinergiId,
      name: process.env.SEED_ADMIN_NAME || "Admin Bersinergi",
      email: process.env.SEED_ADMIN_EMAIL || "admin@bersinergi.or.id",
      password: adminPassword,
      role: "admin",
    });

    await upsertUserWithPassword(db, {
      id: "usr_editor_pelita",
      organizationId: pelitaId,
      name: "Siti Rahma (Pelita Cirebon)",
      email: "editor@pelitacirebon.or.id",
      password: staffPassword,
      role: "editor",
    });

    await upsertUserWithPassword(db, {
      id: "usr_reviewer_pelita",
      organizationId: pelitaId,
      name: "Kang Ahmad (Reviewer Pelita)",
      email: "reviewer@pelitacirebon.or.id",
      password: staffPassword,
      role: "reviewer",
    });

    await upsertUserWithPassword(db, {
      id: "usr_editor_suara",
      organizationId: suaraId,
      name: "Budi Santoso (Suara Warga)",
      email: "editor@suarawarga.or.id",
      password: staffPassword,
      role: "editor",
    });

    // 3. Seed checklist templates dari file teks biasa di repo
    const checklistPath = path.join(
      process.cwd(),
      "ai",
      "checklists",
      "default-checklist.json",
    );
    const items = JSON.parse(
      await readFile(checklistPath, "utf8"),
    ) as SeedChecklistItem[];

    for (const item of items) {
      await db
        .insert(schema.checklistTemplates)
        .values({
          code: item.code,
          category: item.category,
          title: item.title,
          description: item.description,
          sortOrder: item.sortOrder,
          isRequired: item.isRequired,
          isActive: true,
          createdBy: "usr_admin_bersinergi",
          updatedBy: "usr_admin_bersinergi",
        })
        .onConflictDoUpdate({
          target: schema.checklistTemplates.code,
          set: {
            category: item.category,
            title: item.title,
            description: item.description,
            sortOrder: item.sortOrder,
            isRequired: item.isRequired,
            isActive: true,
            updatedBy: "usr_admin_bersinergi",
          },
        });
    }

    // 4. Seed Pedoman Gaya Bahasa Bersama (House Style Guide)
    const stylePath = path.join(
      process.cwd(),
      "ai",
      "style-guide",
      "default-style.json",
    );
    const defaultStyle = JSON.parse(await readFile(stylePath, "utf8")) as {
      name: string;
      voiceSummary: string;
      structureRules: string;
      platformRules: Record<string, string>;
      forbiddenPhrases: string[];
      preferredPhrases: Array<{ avoid: string; use: string }>;
      sampleExamples: string;
    };

    const existingGlobalStyle = await db
      .select({ id: schema.styleGuides.id })
      .from(schema.styleGuides)
      .where(isNull(schema.styleGuides.organizationId))
      .limit(1);

    if (existingGlobalStyle.length === 0) {
      await db.insert(schema.styleGuides).values({
        organizationId: null,
        name: defaultStyle.name,
        voiceSummary: defaultStyle.voiceSummary,
        structureRules: defaultStyle.structureRules,
        platformRules: defaultStyle.platformRules,
        forbiddenPhrases: defaultStyle.forbiddenPhrases,
        preferredPhrases: defaultStyle.preferredPhrases,
        sampleExamples: defaultStyle.sampleExamples,
        isActive: true,
        createdBy: "usr_admin_bersinergi",
        updatedBy: "usr_admin_bersinergi",
      });
      console.log("[seed] Pedoman gaya bahasa bersama dibuat.");
    }

    // 4b. Seed Aturan Sistem Inti AI dari ai/style-guide/system-core-rules.json
    const coreRulesPath = path.join(
      process.cwd(),
      "ai",
      "style-guide",
      "system-core-rules.json",
    );
    const seedCoreRules = JSON.parse(
      await readFile(coreRulesPath, "utf8"),
    ) as Array<{
      code: string;
      domainId: string;
      domainEn: string;
      ruleId: string;
      ruleEn: string;
      sortOrder: number;
      isActive: boolean;
    }>;

    for (const item of seedCoreRules) {
      await db
        .insert(schema.systemCoreRules)
        .values({
          code: item.code,
          domainId: item.domainId,
          domainEn: item.domainEn,
          ruleId: item.ruleId,
          ruleEn: item.ruleEn,
          sortOrder: item.sortOrder,
          isActive: item.isActive,
          createdBy: "usr_admin_bersinergi",
          updatedBy: "usr_admin_bersinergi",
        })
        .onConflictDoNothing({ target: schema.systemCoreRules.code });
    }

    // 4c. Seed Parameter Analisis Kasus dari ai/style-guide/analysis-parameters.json
    const analysisParamsPath = path.join(
      process.cwd(),
      "ai",
      "style-guide",
      "analysis-parameters.json",
    );
    const seedAnalysisParams = JSON.parse(
      await readFile(analysisParamsPath, "utf8"),
    ) as Array<{
      parameterGroup: string;
      code: string;
      labelId: string;
      labelEn: string;
      criteriaId: string;
      criteriaEn: string;
      badgeTone: string;
      sortOrder: number;
      isSystemEnum: boolean;
      isActive: boolean;
    }>;

    for (const param of seedAnalysisParams) {
      await db
        .insert(schema.analysisParameterConfigs)
        .values({
          ...param,
          createdBy: "usr_admin_bersinergi",
          updatedBy: "usr_admin_bersinergi",
        })
        .onConflictDoNothing({
          target: [
            schema.analysisParameterConfigs.parameterGroup,
            schema.analysisParameterConfigs.code,
          ],
        });
    }

    // 5. Seed konfigurasi awal routing model (tanpa hardcode di kode aplikasi)
    const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
    const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
    const openRouterOnly =
      !hasGemini && !hasGroq && Boolean(process.env.OPENROUTER_API_KEY?.trim());

    const defaultRoutes = hasGemini
      ? [
          {
            aliasName: "analysis-model",
            primaryModel: "primary-gemini-flash-lite",
            fallbackOrder: [
              "fallback-groq-oss",
              "fallback-groq-qwen",
              "fallback-openrouter-nvidia",
              "fallback-openrouter-lightning",
            ],
            isEnabled: true,
            maxOutputTokens: 2000,
            outputTokenTarget: 900,
          },
          {
            aliasName: "draft-model",
            primaryModel: "primary-gemini-flash",
            fallbackOrder: [
              "fallback-groq-oss",
              "fallback-openrouter-nvidia",
              "fallback-openrouter-lightning",
              "fallback-openrouter-glm",
            ],
            isEnabled: true,
            maxOutputTokens: 3200,
            outputTokenTarget: 1800,
          },
          {
            aliasName: "check-model",
            primaryModel: "fallback-groq-qwen",
            fallbackOrder: [
              "fallback-groq-20b",
              "fallback-openrouter-nvidia",
              "primary-gemini-flash-lite",
            ],
            isEnabled: true,
            maxOutputTokens: 2800,
            outputTokenTarget: 1400,
          },
        ]
      : hasGroq
        ? [
            {
              aliasName: "analysis-model",
              primaryModel: "fallback-groq-oss",
              fallbackOrder: [
                "fallback-groq-qwen",
                "fallback-groq-20b",
                "fallback-openrouter-nvidia",
                "fallback-openrouter-lightning",
              ],
              isEnabled: true,
              maxOutputTokens: 2000,
              outputTokenTarget: 900,
            },
            {
              aliasName: "draft-model",
              primaryModel: "fallback-groq-oss",
              fallbackOrder: [
                "fallback-groq-20b",
                "fallback-openrouter-nvidia",
                "fallback-openrouter-lightning",
                "fallback-openrouter-glm",
              ],
              isEnabled: true,
              maxOutputTokens: 3200,
              outputTokenTarget: 1800,
            },
            {
              aliasName: "check-model",
              primaryModel: "fallback-groq-qwen",
              fallbackOrder: [
                "fallback-groq-20b",
                "fallback-openrouter-nvidia",
                "fallback-openrouter-lightning",
              ],
              isEnabled: true,
              maxOutputTokens: 2800,
              outputTokenTarget: 1400,
            },
          ]
        : openRouterOnly
          ? [
              {
                aliasName: "analysis-model",
                primaryModel: "fallback-openrouter-nvidia",
                fallbackOrder: [
                  "fallback-openrouter-lightning",
                  "fallback-openrouter-glm",
                  "fallback-openrouter-gemma-fast",
                ],
                isEnabled: true,
                maxOutputTokens: 2000,
                outputTokenTarget: 900,
              },
              {
                aliasName: "draft-model",
                primaryModel: "fallback-openrouter-nvidia",
                fallbackOrder: [
                  "fallback-openrouter-lightning",
                  "fallback-openrouter-glm",
                  "fallback-openrouter-gemma",
                ],
                isEnabled: true,
                maxOutputTokens: 3200,
                outputTokenTarget: 1800,
              },
              {
                aliasName: "check-model",
                primaryModel: "fallback-openrouter-lightning",
                fallbackOrder: [
                  "fallback-openrouter-nvidia",
                  "fallback-openrouter-glm",
                ],
                isEnabled: true,
                maxOutputTokens: 2800,
                outputTokenTarget: 1400,
              },
            ]
          : [];
    for (const route of defaultRoutes) {
      await db
        .insert(schema.modelRoutingConfigs)
        .values(route)
        .onConflictDoNothing({
          target: schema.modelRoutingConfigs.aliasName,
        });
    }

    console.log("[seed] Selesai mengisi data awal Peace Lens AI.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[seed] Gagal:", err);
  process.exit(1);
});
