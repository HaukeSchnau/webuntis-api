import * as Layer from "effect/Layer";
import * as RateLimiter from "effect/persistence/RateLimiter";
import { makeConnectionLayer, type WebUntisConnection } from "./connection.ts";
import { webUntisHttpLayer } from "./http.ts";
import { metadataStateLayer } from "./metadataState.ts";
import { resolverLayer } from "./schoolResolver.ts";
import { sessionStateLayer } from "./sessionState.ts";

/**
 * Builds the runtime every domain service of one connection sits on. The
 * returned layer is a single value, so providing it once gives all services the
 * same session, metadata cache, and cookie jar. Each call builds an independent
 * graph, which is what keeps several schools and accounts apart in one process.
 */
export const makeWebUntisCoreLayer = (connection: WebUntisConnection) => {
  // In-memory, and fresh per connection because `webUntisLayer` builds in `Layer.fresh`.
  const limiterLayer = RateLimiter.layer.pipe(Layer.provide(RateLimiter.layerStoreMemory));
  const connectionLayer = Layer.mergeAll(makeConnectionLayer(connection), limiterLayer);
  const schoolResolverLayer = resolverLayer.pipe(Layer.provideMerge(connectionLayer));
  const sessionLayer = sessionStateLayer.pipe(Layer.provideMerge(schoolResolverLayer));
  const metadataLayer = metadataStateLayer.pipe(Layer.provideMerge(sessionLayer));

  return webUntisHttpLayer.pipe(Layer.provideMerge(metadataLayer));
};
