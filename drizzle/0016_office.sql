CREATE TYPE "public"."reservation_category" AS ENUM('GM', 'SC', 'ST', 'CAT1', '2A', '2B', '3A', '3B');--> statement-breakpoint
CREATE TYPE "public"."doc_status" AS ENUM('GIVEN', 'PENDING');--> statement-breakpoint
CREATE TYPE "public"."entry_route" AS ENUM('SSLC', 'CBSE', 'ICSE', 'PUC', 'ITI');--> statement-breakpoint
CREATE TABLE "admission" (
	"student_id" integer PRIMARY KEY NOT NULL,
	"entry_route" "entry_route" NOT NULL,
	"category" "reservation_category" NOT NULL,
	"sslc_card" "doc_status" DEFAULT 'PENDING' NOT NULL,
	"tc" "doc_status" DEFAULT 'PENDING' NOT NULL,
	"medical" "doc_status" DEFAULT 'PENDING' NOT NULL,
	"caste_cert" "doc_status",
	"qualifying_card" "doc_status",
	"fee_paid" boolean DEFAULT false NOT NULL,
	"created_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admission_caste_cert" CHECK (("admission"."category" = 'GM') = ("admission"."caste_cert" IS NULL)),
	CONSTRAINT "admission_qualifying_card" CHECK (("admission"."entry_route" IN ('PUC', 'ITI')) = ("admission"."qualifying_card" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "exam_back_paper_student" (
	"term_id" integer NOT NULL,
	"student_id" integer NOT NULL,
	"added_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_back_paper_student_pkey" PRIMARY KEY("term_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "exam_form" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "exam_form_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"term_id" integer NOT NULL,
	"student_id" integer NOT NULL,
	"crn" text NOT NULL,
	"given_on" date NOT NULL,
	"recorded_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_form_term_student" UNIQUE("term_id","student_id"),
	CONSTRAINT "exam_form_term_crn" UNIQUE("term_id","crn"),
	CONSTRAINT "exam_form_crn_format" CHECK ("exam_form"."crn" ~ '^[A-Z0-9]{6,30}$')
);
--> statement-breakpoint
CREATE TABLE "exam_form_back_paper" (
	"exam_form_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	CONSTRAINT "exam_form_back_paper_pkey" PRIMARY KEY("exam_form_id","course_id")
);
--> statement-breakpoint
ALTER TABLE "admission" ADD CONSTRAINT "admission_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admission" ADD CONSTRAINT "admission_created_by_staff_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_back_paper_student" ADD CONSTRAINT "exam_back_paper_student_term_id_term_id_fk" FOREIGN KEY ("term_id") REFERENCES "public"."term"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_back_paper_student" ADD CONSTRAINT "exam_back_paper_student_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_back_paper_student" ADD CONSTRAINT "exam_back_paper_student_added_by_staff_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_form" ADD CONSTRAINT "exam_form_term_id_term_id_fk" FOREIGN KEY ("term_id") REFERENCES "public"."term"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_form" ADD CONSTRAINT "exam_form_student_id_student_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_form" ADD CONSTRAINT "exam_form_recorded_by_staff_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_form_back_paper" ADD CONSTRAINT "exam_form_back_paper_exam_form_id_exam_form_id_fk" FOREIGN KEY ("exam_form_id") REFERENCES "public"."exam_form"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_form_back_paper" ADD CONSTRAINT "exam_form_back_paper_course_id_course_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."course"("id") ON DELETE no action ON UPDATE no action;