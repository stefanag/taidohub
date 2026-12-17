ALTER TABLE "organisations" ADD COLUMN "sbk_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "organisations_sbk_id_unique" ON "organisations" USING btree ("sbk_id");