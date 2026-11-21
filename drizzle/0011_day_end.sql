CREATE TABLE "day_end" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "day_end_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"class_group_id" integer NOT NULL,
	"date" date NOT NULL,
	"from_period" smallint NOT NULL,
	"note" text,
	"declared_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "day_end_class_date" UNIQUE("class_group_id","date")
);
--> statement-breakpoint
ALTER TABLE "day_end" ADD CONSTRAINT "day_end_class_group_id_class_group_id_fk" FOREIGN KEY ("class_group_id") REFERENCES "public"."class_group"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_end" ADD CONSTRAINT "day_end_from_period_period_ordinal_fk" FOREIGN KEY ("from_period") REFERENCES "public"."period"("ordinal") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "day_end" ADD CONSTRAINT "day_end_declared_by_staff_id_fk" FOREIGN KEY ("declared_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "day_end_date_idx" ON "day_end" USING btree ("date");