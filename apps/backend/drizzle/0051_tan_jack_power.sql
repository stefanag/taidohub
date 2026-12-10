CREATE TABLE "grading_protocol_mark" (
	"protocol_id" uuid NOT NULL,
	"checkpoint_key" text NOT NULL,
	"points" smallint DEFAULT 1 NOT NULL,
	"copied_from_protocol_id" uuid,
	"marked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grading_protocol_mark_protocol_id_checkpoint_key_pk" PRIMARY KEY("protocol_id","checkpoint_key"),
	CONSTRAINT "grading_protocol_mark_points_range" CHECK ("grading_protocol_mark"."points" BETWEEN 1 AND 2)
);
--> statement-breakpoint
CREATE TABLE "grading_protocol" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrolment_id" uuid NOT NULL,
	"examiner_user_id" text,
	"examiner_name" text NOT NULL,
	"is_head" boolean DEFAULT false NOT NULL,
	"technical_score" integer DEFAULT 100 NOT NULL,
	"written_score" integer,
	"good_points" text,
	"bad_points" text,
	"general_comment" text,
	"notes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"locked_at" timestamp with time zone,
	"approved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grading_protocol_technical_score_range" CHECK ("grading_protocol"."technical_score" BETWEEN 0 AND 100),
	CONSTRAINT "grading_protocol_written_score_range" CHECK ("grading_protocol"."written_score" IS NULL OR "grading_protocol"."written_score" BETWEEN 0 AND 100)
);
--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "protocol_form" text;--> statement-breakpoint
ALTER TABLE "grading_enrolment" ADD COLUMN "protocol_form_version" text;--> statement-breakpoint
ALTER TABLE "grading_protocol_mark" ADD CONSTRAINT "grading_protocol_mark_protocol_id_grading_protocol_id_fk" FOREIGN KEY ("protocol_id") REFERENCES "public"."grading_protocol"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_protocol_mark" ADD CONSTRAINT "grading_protocol_mark_copied_from_protocol_id_grading_protocol_id_fk" FOREIGN KEY ("copied_from_protocol_id") REFERENCES "public"."grading_protocol"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_protocol" ADD CONSTRAINT "grading_protocol_enrolment_id_grading_enrolment_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."grading_enrolment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_protocol" ADD CONSTRAINT "grading_protocol_examiner_user_id_user_id_fk" FOREIGN KEY ("examiner_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "grading_protocol_enrolment_examiner_unique" ON "grading_protocol" USING btree ("enrolment_id","examiner_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "grading_protocol_one_approved" ON "grading_protocol" USING btree ("enrolment_id") WHERE "grading_protocol"."approved_at" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "grading_protocol_examiner_user_id_idx" ON "grading_protocol" USING btree ("examiner_user_id");