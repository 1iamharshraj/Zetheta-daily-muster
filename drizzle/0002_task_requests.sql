CREATE TABLE "task_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"from_id" integer NOT NULL,
	"to_id" integer NOT NULL,
	"text" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"wanted_by" date NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reply" text,
	"task_date" date,
	"task_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "task_requests" ADD CONSTRAINT "task_requests_from_id_people_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_requests" ADD CONSTRAINT "task_requests_to_id_people_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_requests_to_idx" ON "task_requests" USING btree ("to_id","status");--> statement-breakpoint
CREATE INDEX "task_requests_from_idx" ON "task_requests" USING btree ("from_id");