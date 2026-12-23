import {
  boolean,
  index,
  integer,
  jsonb,
  serial,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const userRoleEnum = pgEnum("ecdat_user_role", ["user", "admin"]);
export const scanScenarioEnum = pgEnum("ecdat_scan_scenario", ["python-web", "java-enterprise", "container-mesh", "compliance-heavy", "repository-static"]);
export const scanStatusEnum = pgEnum("ecdat_scan_status", ["completed", "processing", "failed"]);
export const recommendationStatusEnum = pgEnum("ecdat_recommendation_status", ["open", "planned", "accepted"]);

export const users = pgTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: serial("id").primaryKey(),
  /** Supabase Auth user UUID. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: userRoleEnum("role").default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
}).enableRLS();

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const ecdatScans = pgTable(
  "ecdatScans",
  {
    id: serial("id").primaryKey(),
    scanKey: varchar("scanKey", { length: 32 }).notNull(),
    userId: integer("userId").notNull(),
    displayName: varchar("displayName", { length: 160 }).notNull(),
    repositoryUrl: text("repositoryUrl"),
    scenario: scanScenarioEnum("scenario").notNull(),
    status: scanStatusEnum("status").default("completed").notNull(),
    totalAssets: integer("totalAssets").notNull(),
    criticalCount: integer("criticalCount").notNull(),
    quantumVulnerableCount: integer("quantumVulnerableCount").notNull(),
    hndlCount: integer("hndlCount").notNull(),
    quantumReadiness: integer("quantumReadiness").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  table => [unique("ecdatScans_scanKey_unique").on(table.scanKey), index("ecdatScans_userId_idx").on(table.userId)]
).enableRLS();

export const ecdatFindings = pgTable(
  "ecdatFindings",
  {
    id: serial("id").primaryKey(),
    findingKey: varchar("findingKey", { length: 48 }).notNull(),
    scanKey: varchar("scanKey", { length: 32 }).notNull(),
    assetName: varchar("assetName", { length: 160 }).notNull(),
    assetType: varchar("assetType", { length: 64 }).notNull(),
    algorithm: varchar("algorithm", { length: 128 }).notNull(),
    cryptoRole: varchar("cryptoRole", { length: 96 }).notNull(),
    library: varchar("library", { length: 128 }),
    version: varchar("version", { length: 64 }),
    sourceLocation: varchar("sourceLocation", { length: 255 }).notNull(),
    usageContext: varchar("usageContext", { length: 255 }).notNull(),
    dataState: varchar("dataState", { length: 64 }).notNull(),
    environment: varchar("environment", { length: 64 }).notNull(),
    sensitivity: varchar("sensitivity", { length: 64 }).notNull(),
    criticality: varchar("criticality", { length: 64 }).notNull(),
    riskLevel: varchar("riskLevel", { length: 32 }).notNull(),
    classicalRisk: varchar("classicalRisk", { length: 32 }).notNull(),
    quantumRisk: varchar("quantumRisk", { length: 32 }).notNull(),
    quantumVulnerable: boolean("quantumVulnerable").notNull(),
    hndlExposure: boolean("hndlExposure").notNull(),
    dataLifetimeYears: integer("dataLifetimeYears").notNull(),
    migrationMonths: integer("migrationMonths").notNull(),
    confidence: integer("confidence").notNull(),
    evidence: text("evidence").notNull(),
    provenance: text("provenance").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [unique("ecdatFindings_scanKey_findingKey_unique").on(table.scanKey, table.findingKey)]
).enableRLS();

export const ecdatAssumptions = pgTable(
  "ecdatAssumptions",
  {
    id: serial("id").primaryKey(),
    scanKey: varchar("scanKey", { length: 32 }).notNull(),
    assumptionKey: varchar("assumptionKey", { length: 96 }).notNull(),
    label: varchar("label", { length: 160 }).notNull(),
    value: varchar("value", { length: 64 }).notNull(),
    unit: varchar("unit", { length: 48 }).notNull(),
    source: varchar("source", { length: 160 }).notNull(),
    confidence: integer("confidence").notNull(),
    userConfirmed: boolean("userConfirmed").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  table => [index("ecdatAssumptions_scanKey_idx").on(table.scanKey)]
).enableRLS();

export const ecdatRecommendations = pgTable(
  "ecdatRecommendations",
  {
    id: serial("id").primaryKey(),
    scanKey: varchar("scanKey", { length: 32 }).notNull(),
    findingKey: varchar("findingKey", { length: 48 }).notNull(),
    recommendationType: varchar("recommendationType", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    candidate: varchar("candidate", { length: 255 }).notNull(),
    migrationNotes: text("migrationNotes").notNull(),
    compatibility: text("compatibility").notNull(),
    indicativeEffort: varchar("indicativeEffort", { length: 128 }).notNull(),
    indicativeLatency: varchar("indicativeLatency", { length: 128 }).notNull(),
    priority: integer("priority").notNull(),
    status: recommendationStatusEnum("status").default("open").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().$onUpdate(() => new Date()).notNull(),
  },
  table => [index("ecdatRecommendations_scanKey_idx").on(table.scanKey), index("ecdatRecommendations_findingKey_idx").on(table.findingKey)]
).enableRLS();

export const ecdatRelationships = pgTable(
  "ecdatRelationships",
  {
    id: serial("id").primaryKey(),
    scanKey: varchar("scanKey", { length: 32 }).notNull(),
    sourceNode: varchar("sourceNode", { length: 96 }).notNull(),
    targetNode: varchar("targetNode", { length: 96 }).notNull(),
    relationship: varchar("relationship", { length: 96 }).notNull(),
    evidence: text("evidence").notNull(),
    confidence: integer("confidence").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("ecdatRelationships_scanKey_idx").on(table.scanKey)]
).enableRLS();

export const ecdatMigrationWaves = pgTable(
  "ecdatMigrationWaves",
  {
    id: serial("id").primaryKey(),
    scanKey: varchar("scanKey", { length: 32 }).notNull(),
    wave: integer("wave").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    rationale: text("rationale").notNull(),
    scope: text("scope").notNull(),
    indicativeEffort: varchar("indicativeEffort", { length: 128 }).notNull(),
    dependencies: text("dependencies").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  table => [index("ecdatMigrationWaves_scanKey_idx").on(table.scanKey)]
).enableRLS();

export type EcdatScan = typeof ecdatScans.$inferSelect;
export type InsertEcdatScan = typeof ecdatScans.$inferInsert;
export type EcdatFinding = typeof ecdatFindings.$inferSelect;
export type InsertEcdatFinding = typeof ecdatFindings.$inferInsert;


export const ecdatLabJobs = pgTable("ecdatLabJobs", {
  id: varchar("id", { length: 32 }).primaryKey(),
  userId: integer("userId").notNull(),
  scanKey: varchar("scanKey", { length: 32 }).notNull(),
  findingKey: varchar("findingKey", { length: 48 }).notNull(),
  sandboxName: varchar("sandboxName", { length: 80 }),
  state: jsonb("state").$type<import("../shared/remediationEngine").LabRecord>().notNull(),
  busy: boolean("busy").notNull().default(false),
  lease: varchar("lease", { length: 32 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
}, table => [index("ecdatLabJobs_owner_idx").on(table.userId, table.scanKey, table.findingKey)]).enableRLS();
