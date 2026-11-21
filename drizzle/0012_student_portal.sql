ALTER TABLE "parent_session" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "college_settings" ADD COLUMN "student_default_password_hash" text;--> statement-breakpoint
ALTER TABLE "parent_session" ADD COLUMN "student_id" integer;--> statement-breakpoint
ALTER TABLE "student" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "parent_session" ADD CONSTRAINT "parent_session_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "parent_session_student_idx" ON "parent_session" USING btree ("student_id");--> statement-breakpoint
ALTER TABLE "parent_session" ADD CONSTRAINT "parent_session_one_owner" CHECK (("parent_session"."phone" IS NULL) <> ("parent_session"."student_id" IS NULL));