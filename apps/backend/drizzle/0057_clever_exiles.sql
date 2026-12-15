CREATE TABLE "belt_rank_images" (
	"rank_id" uuid PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "belt_ranks" ADD COLUMN "image_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "belt_rank_images" ADD CONSTRAINT "belt_rank_images_rank_id_belt_ranks_id_fk" FOREIGN KEY ("rank_id") REFERENCES "public"."belt_ranks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "belt_ranks" DROP COLUMN "image_url";