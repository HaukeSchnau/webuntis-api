import * as Schema from "effect/Schema";

export const SessionStatusSchema = Schema.Struct({
  expiresInMs: Schema.Int,
});

export type SessionStatus = typeof SessionStatusSchema.Type;
