DROP INDEX "quotes_organisation_lang_idx";--> statement-breakpoint
ALTER TABLE "quotes" ALTER COLUMN "text_sv" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "quotes" ALTER COLUMN "text_en" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "quotes" ALTER COLUMN "text_fi" SET NOT NULL;--> statement-breakpoint
CREATE INDEX "quotes_organisation_idx" ON "quotes" USING btree ("organisation_id");--> statement-breakpoint
ALTER TABLE "quotes" DROP COLUMN "lang";--> statement-breakpoint
ALTER TABLE "quotes" DROP COLUMN "text";--> statement-breakpoint
ALTER TABLE "quotes" DROP COLUMN "source";