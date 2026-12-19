CREATE TABLE "project_context_edits" (
	"repo_id" uuid NOT NULL,
	"path" text NOT NULL,
	"content" text NOT NULL,
	"base_sha256" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_context_edits_repo_id_path_pk" PRIMARY KEY("repo_id","path")
);
--> statement-breakpoint
ALTER TABLE "skills" ADD COLUMN "context_paths" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "context_paths" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "project_context_edits" ADD CONSTRAINT "project_context_edits_repo_id_repos_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_context_paths_max" CHECK (cardinality("skills"."context_paths") <= 50);--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_context_paths_max" CHECK (cardinality("agents"."context_paths") <= 50);