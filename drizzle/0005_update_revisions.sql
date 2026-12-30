CREATE TABLE "update_revision" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"update_id" text NOT NULL,
	"revision_number" integer NOT NULL,
	"done_this_week" text NOT NULL,
	"next_week" text NOT NULL,
	"risks_blockers" text NOT NULL,
	"edited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "update_revision_update_id_revision_number_unique" UNIQUE("update_id","revision_number")
);
--> statement-breakpoint
ALTER TABLE "update_revision" ADD CONSTRAINT "update_revision_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "update_revision" ADD CONSTRAINT "update_revision_update_id_update_id_fk" FOREIGN KEY ("update_id") REFERENCES "public"."update"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "update_revision" ADD CONSTRAINT "update_revision_edited_by_user_id_fk" FOREIGN KEY ("edited_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;