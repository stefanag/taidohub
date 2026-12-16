CREATE TABLE "quote_settings" (
	"organisation_id" uuid PRIMARY KEY NOT NULL,
	"include_system_quotes" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "text_sv" text;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "text_en" text;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "text_fi" text;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "source_sv" text;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "source_en" text;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "source_fi" text;--> statement-breakpoint
ALTER TABLE "quote_settings" ADD CONSTRAINT "quote_settings_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE cascade ON UPDATE no action;