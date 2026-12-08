ALTER TABLE "user_profile" ADD COLUMN "sex" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "taidoka_first_name" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "taidoka_last_name" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "taidoka_sex" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "applied_grade" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "result_grade" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "score" integer;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_score_range" CHECK ("grading_enrolment"."score" IS NULL OR "grading_enrolment"."score" BETWEEN 0 AND 100);