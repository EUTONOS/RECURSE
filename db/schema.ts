import { sqliteTable, text, integer, index, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";
export const reviews = sqliteTable("reviews", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  profile: text("profile").notNull(),
  kind: text("kind").notNull(),
  step: integer("step").notNull(),
  state: text("state").notNull(),
  token: text("token").notNull(),
  prev: text("prev").notNull(),
  fingerprint: text("fingerprint").notNull(),
  signal: text("signal").notNull(),
  started: integer("started").notNull(),
  updated: integer("updated").notNull(),
  checkpoints: text("checkpoints").notNull()
}, t => [index("owner_updated").on(t.owner,t.updated)]);

export const workspaceProjects = sqliteTable("workspace_projects", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  metadataUpdated: integer("metadata_updated").notNull().default(0),
  activeRelease: text("active_release"),
  created: integer("created").notNull()
}, t => [uniqueIndex("workspace_owner_name").on(t.owner, t.name)]);

export const workspaceFiles = sqliteTable("workspace_files", {
  projectId: text("project_id").notNull().references(() => workspaceProjects.id, { onDelete: "cascade" }),
  path: text("path").notNull(),
  portablePath: text("portable_path").notNull(),
  revision: integer("revision").notNull(),
  bytes: integer("bytes").notNull(),
  updated: integer("updated").notNull(),
  content: text("content").notNull()
}, t => [primaryKey({ columns: [t.projectId, t.path] })]);

export const workspaceReleases = sqliteTable("workspace_releases", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => workspaceProjects.id, { onDelete: "cascade" }),
  path: text("path").notNull(),
  sourceRevision: integer("source_revision").notNull(),
  bytes: integer("bytes").notNull(),
  sha256: text("sha256").notNull(),
  created: integer("created").notNull(),
  publishedAt: integer("published_at"),
  content: text("content").notNull()
}, t => [uniqueIndex("workspace_release_revision").on(t.projectId,t.path,t.sourceRevision)]);
