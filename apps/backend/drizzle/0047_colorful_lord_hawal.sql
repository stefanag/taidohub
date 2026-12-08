CREATE TABLE "grading_condition" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrolment_id" uuid NOT NULL,
	"description" text NOT NULL,
	"deadline" date NOT NULL,
	"responsible_examiner_id" text,
	"status" text DEFAULT 'active' NOT NULL,
	"resolved_by_user_id" text,
	"resolved_at" timestamp with time zone,
	"resolution_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grading_condition_enrolment_id_unique" UNIQUE("enrolment_id"),
	CONSTRAINT "grading_condition_resolved_pair" CHECK (("grading_condition"."status" = 'active') = ("grading_condition"."resolved_at" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "grading_condition" ADD CONSTRAINT "grading_condition_enrolment_id_grading_enrolment_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."grading_enrolment"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_condition" ADD CONSTRAINT "grading_condition_responsible_examiner_id_user_id_fk" FOREIGN KEY ("responsible_examiner_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grading_condition" ADD CONSTRAINT "grading_condition_resolved_by_user_id_user_id_fk" FOREIGN KEY ("resolved_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grading_condition_responsible_status_idx" ON "grading_condition" USING btree ("responsible_examiner_id","status");