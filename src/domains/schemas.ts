/**
 * Public schema surface, published as `@schnau/webuntis-api/schemas`: every
 * `src/domains/<domain>/schema.ts`. Schemas that are transport details (bootstrap projections,
 * discovery payloads) live under `src/internal`, unreachable from this entry point.
 */
export * from "./app/schema.ts";

export * from "./classreg/schema.ts";

export * from "./exams/schema.ts";

export * from "./messages/schema.ts";

export * from "./profile/schema.ts";

export * from "./schools/schema.ts";

export * from "./session/schema.ts";

export * from "./tenant/schema.ts";

export * from "./timetable/schema.ts";
