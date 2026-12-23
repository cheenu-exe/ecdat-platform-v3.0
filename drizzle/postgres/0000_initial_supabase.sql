CREATE TYPE "public"."ecdat_recommendation_status" AS ENUM('open', 'planned', 'accepted');--> statement-breakpoint
CREATE TYPE "public"."ecdat_scan_scenario" AS ENUM('python-web', 'java-enterprise', 'container-mesh', 'compliance-heavy', 'repository-static');--> statement-breakpoint
CREATE TYPE "public"."ecdat_scan_status" AS ENUM('completed', 'processing', 'failed');--> statement-breakpoint
CREATE TYPE "public"."ecdat_user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TABLE "ecdatAssumptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"scanKey" varchar(32) NOT NULL,
	"assumptionKey" varchar(96) NOT NULL,
	"label" varchar(160) NOT NULL,
	"value" varchar(64) NOT NULL,
	"unit" varchar(48) NOT NULL,
	"source" varchar(160) NOT NULL,
	"confidence" integer NOT NULL,
	"userConfirmed" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ecdatAssumptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ecdatFindings" (
	"id" serial PRIMARY KEY NOT NULL,
	"findingKey" varchar(48) NOT NULL,
	"scanKey" varchar(32) NOT NULL,
	"assetName" varchar(160) NOT NULL,
	"assetType" varchar(64) NOT NULL,
	"algorithm" varchar(128) NOT NULL,
	"cryptoRole" varchar(96) NOT NULL,
	"library" varchar(128),
	"version" varchar(64),
	"sourceLocation" varchar(255) NOT NULL,
	"usageContext" varchar(255) NOT NULL,
	"dataState" varchar(64) NOT NULL,
	"environment" varchar(64) NOT NULL,
	"sensitivity" varchar(64) NOT NULL,
	"criticality" varchar(64) NOT NULL,
	"riskLevel" varchar(32) NOT NULL,
	"classicalRisk" varchar(32) NOT NULL,
	"quantumRisk" varchar(32) NOT NULL,
	"quantumVulnerable" boolean NOT NULL,
	"hndlExposure" boolean NOT NULL,
	"dataLifetimeYears" integer NOT NULL,
	"migrationMonths" integer NOT NULL,
	"confidence" integer NOT NULL,
	"evidence" text NOT NULL,
	"provenance" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ecdatFindings_scanKey_findingKey_unique" UNIQUE("scanKey","findingKey")
);
--> statement-breakpoint
ALTER TABLE "ecdatFindings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ecdatMigrationWaves" (
	"id" serial PRIMARY KEY NOT NULL,
	"scanKey" varchar(32) NOT NULL,
	"wave" integer NOT NULL,
	"title" varchar(160) NOT NULL,
	"rationale" text NOT NULL,
	"scope" text NOT NULL,
	"indicativeEffort" varchar(128) NOT NULL,
	"dependencies" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ecdatMigrationWaves" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ecdatRecommendations" (
	"id" serial PRIMARY KEY NOT NULL,
	"scanKey" varchar(32) NOT NULL,
	"findingKey" varchar(48) NOT NULL,
	"recommendationType" varchar(64) NOT NULL,
	"title" varchar(255) NOT NULL,
	"candidate" varchar(255) NOT NULL,
	"migrationNotes" text NOT NULL,
	"compatibility" text NOT NULL,
	"indicativeEffort" varchar(128) NOT NULL,
	"indicativeLatency" varchar(128) NOT NULL,
	"priority" integer NOT NULL,
	"status" "ecdat_recommendation_status" DEFAULT 'open' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ecdatRecommendations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ecdatRelationships" (
	"id" serial PRIMARY KEY NOT NULL,
	"scanKey" varchar(32) NOT NULL,
	"sourceNode" varchar(96) NOT NULL,
	"targetNode" varchar(96) NOT NULL,
	"relationship" varchar(96) NOT NULL,
	"evidence" text NOT NULL,
	"confidence" integer NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ecdatRelationships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "ecdatScans" (
	"id" serial PRIMARY KEY NOT NULL,
	"scanKey" varchar(32) NOT NULL,
	"userId" integer NOT NULL,
	"displayName" varchar(160) NOT NULL,
	"repositoryUrl" text,
	"scenario" "ecdat_scan_scenario" NOT NULL,
	"status" "ecdat_scan_status" DEFAULT 'completed' NOT NULL,
	"totalAssets" integer NOT NULL,
	"criticalCount" integer NOT NULL,
	"quantumVulnerableCount" integer NOT NULL,
	"hndlCount" integer NOT NULL,
	"quantumReadiness" integer NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ecdatScans_scanKey_unique" UNIQUE("scanKey")
);
--> statement-breakpoint
ALTER TABLE "ecdatScans" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"openId" varchar(64) NOT NULL,
	"name" text,
	"email" varchar(320),
	"loginMethod" varchar(64),
	"role" "ecdat_user_role" DEFAULT 'user' NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"lastSignedIn" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_openId_unique" UNIQUE("openId")
);
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "ecdatAssumptions_scanKey_idx" ON "ecdatAssumptions" USING btree ("scanKey");--> statement-breakpoint
CREATE INDEX "ecdatMigrationWaves_scanKey_idx" ON "ecdatMigrationWaves" USING btree ("scanKey");--> statement-breakpoint
CREATE INDEX "ecdatRecommendations_scanKey_idx" ON "ecdatRecommendations" USING btree ("scanKey");--> statement-breakpoint
CREATE INDEX "ecdatRecommendations_findingKey_idx" ON "ecdatRecommendations" USING btree ("findingKey");--> statement-breakpoint
CREATE INDEX "ecdatRelationships_scanKey_idx" ON "ecdatRelationships" USING btree ("scanKey");--> statement-breakpoint
CREATE INDEX "ecdatScans_userId_idx" ON "ecdatScans" USING btree ("userId");