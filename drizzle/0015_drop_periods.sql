DROP VIEW "session_time";--> statement-breakpoint
DROP VIEW "bell_time";--> statement-breakpoint
ALTER TABLE "class_session" DROP CONSTRAINT "class_session_period_order";--> statement-breakpoint
ALTER TABLE "timetable_slot" DROP CONSTRAINT "timetable_slot_period_order";--> statement-breakpoint
ALTER TABLE "class_session" DROP CONSTRAINT "class_session_start_period_period_ordinal_fk";
--> statement-breakpoint
ALTER TABLE "class_session" DROP CONSTRAINT "class_session_end_period_period_ordinal_fk";
--> statement-breakpoint
ALTER TABLE "day_end" DROP CONSTRAINT "day_end_from_period_period_ordinal_fk";
--> statement-breakpoint
ALTER TABLE "timetable_slot" DROP CONSTRAINT "timetable_slot_start_period_period_ordinal_fk";
--> statement-breakpoint
ALTER TABLE "timetable_slot" DROP CONSTRAINT "timetable_slot_end_period_period_ordinal_fk";
--> statement-breakpoint
ALTER TABLE "class_session" ALTER COLUMN "starts_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" ALTER COLUMN "ends_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "day_end" ALTER COLUMN "from_time" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_slot" ALTER COLUMN "starts_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable_slot" ALTER COLUMN "ends_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "class_session" DROP COLUMN "start_period";--> statement-breakpoint
ALTER TABLE "class_session" DROP COLUMN "end_period";--> statement-breakpoint
ALTER TABLE "day_end" DROP COLUMN "from_period";--> statement-breakpoint
ALTER TABLE "timetable_slot" DROP COLUMN "start_period";--> statement-breakpoint
ALTER TABLE "timetable_slot" DROP COLUMN "end_period";--> statement-breakpoint
ALTER TABLE "class_session" ADD CONSTRAINT "class_session_time_order" CHECK ("class_session"."ends_at" > "class_session"."starts_at");--> statement-breakpoint
ALTER TABLE "timetable_slot" ADD CONSTRAINT "timetable_slot_time_order" CHECK ("timetable_slot"."ends_at" > "timetable_slot"."starts_at");--> statement-breakpoint
DROP TABLE "bell_period" CASCADE;--> statement-breakpoint
DROP TABLE "period" CASCADE;
