import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { makeOperations } from "#/internal/domain.ts";
import type { WebUntisError } from "#/internal/errors.ts";
import { WebUntisHttp } from "#/internal/http.ts";
import type { Schoolyear } from "#/domains/tenant/schema.ts";
import { SchoolyearsRequests } from "./requests.ts";

export interface SchoolyearsClientShape {
  readonly list: Effect.Effect<ReadonlyArray<Schoolyear>, WebUntisError>;
}

export class SchoolyearsClient extends Context.Service<SchoolyearsClient, SchoolyearsClientShape>()(
  "webuntis/SchoolyearsClient",
) {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const http = yield* WebUntisHttp;

      const { read } = makeOperations(http, "SchoolyearsClient");

      return SchoolyearsClient.of({
        list: read("list", SchoolyearsRequests.list),
      });
    }),
  );
}
