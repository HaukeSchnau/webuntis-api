import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Redacted from "effect/Redacted";
import type * as Schema from "effect/Schema";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import type * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { makeWebUntisResearchLayer } from "#/client.ts";
import { Credential, type SchoolTarget, type WebUntisConnection } from "#/internal/connection.ts";
import type { WebUntisError } from "#/internal/errors.ts";
import type { WebUntisHttp } from "#/internal/http.ts";
import {
  type HeaderParams,
  type QueryParams,
  request,
  RequestPolicy,
  schemaRequest,
} from "#/internal/request.ts";

export const testSchoolTarget: SchoolTarget = {
  loginName: "igs-lilienthal",
  serverUrl: "https://igs-lilienthal.webuntis.com/WebUntis/?school=igs-lilienthal",
};

export const testConnection: WebUntisConnection = {
  school: testSchoolTarget,
  credential: Credential.Password({ username: "tester", password: Redacted.make("secret") }),
};

interface JwtPayload {
  readonly exp?: number;
}

const encodeJwt = (payloadValue: JwtPayload) => {
  const header = "eyJhbGciOiJub25lIn0";

  const payload = btoa(JSON.stringify(payloadValue))
    .replace(/\+/gu, "-")
    .replace(/\//gu, "_")
    .replace(/=+$/gu, "");

  return `${header}.${payload}.signature`;
};

/** Unsigned JWT that expires `expSecondsFromNow` seconds from now. */
export const makeJwt = (expSecondsFromNow = 3_600) =>
  encodeJwt({ exp: Math.floor(Date.now() / 1_000) + expSecondsFromNow });

/** Unsigned JWT with no `exp` claim, so the caller must fall back to a default. */
export const makeJwtWithoutExpiry = () => encodeJwt({});

export const jsonResponse = (body: unknown, init: ResponseInit = {}) => {
  const headers = new Headers(init.headers);

  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  return new Response(JSON.stringify(body), {
    ...init,
    status: 200,
    headers,
  });
};

const transportError = (request: HttpClientRequest.HttpClientRequest, cause: unknown) =>
  new HttpClientError.HttpClientError({
    reason: new HttpClientError.TransportError({ request, cause }),
  });

/** A handler returns `undefined` for a request it doesn't expect, and the request fails. */
export const makeMockHttpClient = (
  handler: (
    request: HttpClientRequest.HttpClientRequest,
  ) => Response | undefined | Promise<Response | undefined>,
) =>
  HttpClient.make((request) =>
    Effect.tryPromise({
      try: async () => handler(request),
      catch: (cause) => transportError(request, cause),
    }).pipe(
      Effect.flatMap((response) =>
        response === undefined
          ? Effect.fail(
              transportError(
                request,
                new Error(`Unexpected request: ${request.method} ${request.url}`),
              ),
            )
          : Effect.succeed(HttpClientResponse.fromWeb(request, response)),
      ),
    ),
  );

/** A mock `HttpClient` as a layer, for code that takes the client from context. */
export const mockHttpLayer = (handler: Parameters<typeof makeMockHttpClient>[0]) =>
  Layer.succeed(HttpClient.HttpClient, makeMockHttpClient(handler));

export const makeCoreTestLayer = (
  handler: Parameters<typeof makeMockHttpClient>[0],
  connection: WebUntisConnection = testConnection,
) => makeWebUntisResearchLayer(connection).pipe(Layer.provide(mockHttpLayer(handler)));

interface TestGetOptions {
  readonly query?: QueryParams | undefined;
  readonly headers?: HeaderParams | undefined;
  readonly policy?: RequestPolicy | undefined;
  readonly supportsSchoolYearScope?: boolean | undefined;
}

export const testGet = (
  http: WebUntisHttp["Service"],
  path: string,
  options: TestGetOptions = {},
) =>
  http.request(
    request<void>({
      method: "GET",
      path,
      policy: options.policy ?? RequestPolicy.Metadata,
      query: () => options.query ?? {},
      headers: () => options.headers ?? {},
      supportsSchoolYearScope: options.supportsSchoolYearScope,
    }),
    undefined,
  );

export const testGetSchema = <S extends Schema.Top>(
  http: WebUntisHttp["Service"],
  path: string,
  schema: S,
  options: TestGetOptions = {},
): Effect.Effect<S["Type"], WebUntisError, S["DecodingServices"]> =>
  http.requestSchema(
    schemaRequest<void, S>({
      method: "GET",
      path,
      policy: options.policy ?? RequestPolicy.Metadata,
      query: () => options.query ?? {},
      headers: () => options.headers ?? {},
      supportsSchoolYearScope: options.supportsSchoolYearScope,
      schema,
    }),
    undefined,
  );
