CREATE TABLE IF NOT EXISTS "ecdatLabJobs" (
	"id" varchar(32) PRIMARY KEY NOT NULL,
	"userId" integer NOT NULL,
	"scanKey" varchar(32) NOT NULL,
	"findingKey" varchar(48) NOT NULL,
	"sandboxName" varchar(80),
	"state" jsonb NOT NULL,
	"busy" boolean DEFAULT false NOT NULL,
	"lease" varchar(32),
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ecdatLabJobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ecdatLabJobs_owner_idx" ON "ecdatLabJobs" USING btree ("userId","scanKey","findingKey");
--> statement-breakpoint
REVOKE ALL ON "ecdatLabJobs" FROM anon, authenticated;
