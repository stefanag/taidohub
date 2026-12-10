DROP INDEX "rank_history_event_id_user_id_unique";--> statement-breakpoint
ALTER TABLE "belt_ranks" ADD COLUMN "two_step_allowed" boolean;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "two_step_rank_id" uuid;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "two_step_rank_history_id" uuid;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_two_step_rank_id_belt_ranks_id_fk" FOREIGN KEY ("two_step_rank_id") REFERENCES "public"."belt_ranks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_two_step_rank_history_id_rank_history_id_fk" FOREIGN KEY ("two_step_rank_history_id") REFERENCES "public"."rank_history"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rank_history_event_id_user_id_rank_id_unique" ON "rank_history" USING btree ("event_id","user_id","rank_id") WHERE "rank_history"."event_id" IS NOT NULL;