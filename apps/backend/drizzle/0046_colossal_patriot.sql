CREATE TABLE "grading_event_examiner" (
	"event_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"is_head" boolean DEFAULT false NOT NULL,
	CONSTRAINT "grading_event_examiner_event_id_user_id_pk" PRIMARY KEY("event_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "grading_examiner" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"max_rank_id" uuid NOT NULL,
	"appointed_by_user_id" text,
	"appointed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by_user_id" text
);
--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "result" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "result_by_user_id" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "result_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "rank_history_id" uuid;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "taidoka_name" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "taidoka_birth_date" date;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "club_organisation_id" uuid;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "club_name" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "rank_name" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "belt_system_name" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "examiner_name" text;--> statement-breakpoint
ALTER TABLE "grading_event_examiner" ADD CONSTRAINT "grading_event_examiner_event_id_grading_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."grading_event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_event_examiner" ADD CONSTRAINT "grading_event_examiner_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_examiner" ADD CONSTRAINT "grading_examiner_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_examiner" ADD CONSTRAINT "grading_examiner_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_examiner" ADD CONSTRAINT "grading_examiner_max_rank_id_belt_ranks_id_fk" FOREIGN KEY ("max_rank_id") REFERENCES "public"."belt_ranks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_examiner" ADD CONSTRAINT "grading_examiner_appointed_by_user_id_user_id_fk" FOREIGN KEY ("appointed_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_examiner" ADD CONSTRAINT "grading_examiner_revoked_by_user_id_user_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grading_event_examiner_user_id_idx" ON "grading_event_examiner" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "grading_examiner_one_active" ON "grading_examiner" USING btree ("organisation_id","user_id") WHERE "grading_examiner"."revoked_at" IS NULL;--> statement-breakpoint
CREATE INDEX "grading_examiner_user_id_idx" ON "grading_examiner" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "rank_history" ADD CONSTRAINT "rank_history_event_id_grading_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."grading_event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_result_by_user_id_user_id_fk" FOREIGN KEY ("result_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_rank_history_id_rank_history_id_fk" FOREIGN KEY ("rank_history_id") REFERENCES "public"."rank_history"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_club_organisation_id_organisations_id_fk" FOREIGN KEY ("club_organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD CONSTRAINT "grading_enrolment_result_pair" CHECK (("grading_enrolment"."result" IS NULL) = ("grading_enrolment"."result_at" IS NULL));