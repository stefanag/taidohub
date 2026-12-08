CREATE TABLE "grading_enrolment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" text,
	"rank_id" uuid NOT NULL,
	"enrolled_by_user_id" text,
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone,
	"withdrawn_by_user_id" text
);
--> statement-breakpoint
CREATE TABLE "grading_event_rank" (
	"event_id" uuid NOT NULL,
	"rank_id" uuid NOT NULL,
	CONSTRAINT "grading_event_rank_event_id_rank_id_pk" PRIMARY KEY("event_id","rank_id")
);
--> statement-breakpoint
CREATE TABLE "grading_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"date" date NOT NULL,
	"starts_at" time,
	"location" text,
	"title" text,
	"notes" text,
	"enrolment_closes_on" date,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_event_id_grading_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."grading_event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_rank_id_belt_ranks_id_fk" FOREIGN KEY ("rank_id") REFERENCES "public"."belt_ranks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_enrolled_by_user_id_user_id_fk" FOREIGN KEY ("enrolled_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_withdrawn_by_user_id_user_id_fk" FOREIGN KEY ("withdrawn_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_event_rank" ADD CONSTRAINT "grading_event_rank_event_id_grading_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."grading_event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_event_rank" ADD CONSTRAINT "grading_event_rank_rank_id_belt_ranks_id_fk" FOREIGN KEY ("rank_id") REFERENCES "public"."belt_ranks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_event" ADD CONSTRAINT "grading_event_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_event" ADD CONSTRAINT "grading_event_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "grading_enrolment_one_active_per_user" ON "grading_enrolment" USING btree ("event_id","user_id") WHERE "grading_enrolment"."withdrawn_at" IS NULL;--> statement-breakpoint
CREATE INDEX "grading_enrolment_user_id_idx" ON "grading_enrolment" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "grading_event_date_idx" ON "grading_event" USING btree ("date");--> statement-breakpoint
CREATE INDEX "grading_event_organisation_id_idx" ON "grading_event" USING btree ("organisation_id");