CREATE TABLE "grading_guest_application" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"rank_id" uuid NOT NULL,
	"held_rank_id" uuid,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"birth_date" date NOT NULL,
	"sex" text NOT NULL,
	"club_organisation_id" uuid,
	"email" text,
	"locale" text DEFAULT 'en' NOT NULL,
	"privacy_version_id" uuid,
	"confirm_token_hash" text,
	"confirm_expires_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"manage_token_hash" text,
	"status" text DEFAULT 'unconfirmed' NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp with time zone,
	"enrolment_id" uuid,
	"result_mailed_at" timestamp with time zone,
	"result_mail_failed" boolean DEFAULT false NOT NULL,
	"erased_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grading_guest_application_confirm_token_hash_unique" UNIQUE("confirm_token_hash"),
	CONSTRAINT "grading_guest_application_manage_token_hash_unique" UNIQUE("manage_token_hash"),
	CONSTRAINT "grading_guest_application_enrolment_id_unique" UNIQUE("enrolment_id")
);
--> statement-breakpoint
ALTER TABLE "grading_event" ADD COLUMN "guest_link_token" text;--> statement-breakpoint
ALTER TABLE "grading_guest_application" ADD CONSTRAINT "grading_guest_application_event_id_grading_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."grading_event"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_guest_application" ADD CONSTRAINT "grading_guest_application_rank_id_belt_ranks_id_fk" FOREIGN KEY ("rank_id") REFERENCES "public"."belt_ranks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_guest_application" ADD CONSTRAINT "grading_guest_application_held_rank_id_belt_ranks_id_fk" FOREIGN KEY ("held_rank_id") REFERENCES "public"."belt_ranks"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_guest_application" ADD CONSTRAINT "grading_guest_application_club_organisation_id_organisations_id_fk" FOREIGN KEY ("club_organisation_id") REFERENCES "public"."organisations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_guest_application" ADD CONSTRAINT "grading_guest_application_decided_by_user_id_user_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_guest_application" ADD CONSTRAINT "grading_guest_application_enrolment_id_grading_enrolment_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."grading_enrolment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "grading_guest_application_one_open_per_email" ON "grading_guest_application" USING btree ("event_id","email") WHERE "grading_guest_application"."status" IN ('unconfirmed', 'pending', 'approved');--> statement-breakpoint
CREATE INDEX "grading_guest_application_event_id_idx" ON "grading_guest_application" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "grading_guest_application_email_idx" ON "grading_guest_application" USING btree ("email");--> statement-breakpoint
ALTER TABLE "grading_event" ADD CONSTRAINT "grading_event_guest_link_token_unique" UNIQUE("guest_link_token");