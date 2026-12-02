import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { makeOperations } from "#/internal/domain.ts";
import type { WebUntisError } from "#/internal/errors.ts";
import { WebUntisHttp } from "#/internal/http.ts";
import { SessionRequests, type SessionStatusRequest } from "./requests.ts";
import type { SessionStatus } from "./schema.ts";

export interface SessionClientShape {
  readonly getStatus: (
    request?: SessionStatusRequest,
  ) => Effect.Effect<SessionStatus, WebUntisError>;
}

export class SessionClient extends Context.Service<SessionClient, SessionClientShape>()(
  "webuntis/SessionClient",
) {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const http = yield* WebUntisHttp;

      const { callOptional } = makeOperations(http, "SessionClient");

      return SessionClient.of({
        getStatus: callOptional("getStatus", SessionRequests.getStatus, {}),
      });
    }),
  );
}

export type { SessionStatusRequest };
