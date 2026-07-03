import type { TraceAttributes, TraceObservationType, Tracer } from "@/src/domain/ports";

type LangfuseTracingModule = typeof import("@langfuse/tracing");
type LangfuseOtelModule = typeof import("@langfuse/otel");
type OtelSdkModule = typeof import("@opentelemetry/sdk-node");

type LangfuseRuntime = {
  tracing: LangfuseTracingModule;
  processor: import("@langfuse/otel").LangfuseSpanProcessor;
};

let runtimePromise: Promise<LangfuseRuntime | undefined> | undefined;

function hasLangfuseCredentials(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.LANGFUSE_PUBLIC_KEY?.trim() && env.LANGFUSE_SECRET_KEY?.trim());
}

function isTracingEnabled(env: NodeJS.ProcessEnv): boolean {
  return env.LANGFUSE_TRACING_ENABLED !== "false" && hasLangfuseCredentials(env);
}

function toLangfuseType(type: TraceObservationType) {
  return { asType: type };
}

async function loadRuntime(env: NodeJS.ProcessEnv): Promise<LangfuseRuntime | undefined> {
  if (!isTracingEnabled(env)) return undefined;

  const [{ LangfuseSpanProcessor }, { NodeSDK }, tracing] = await Promise.all([
    import("@langfuse/otel") as Promise<LangfuseOtelModule>,
    import("@opentelemetry/sdk-node") as Promise<OtelSdkModule>,
    import("@langfuse/tracing") as Promise<LangfuseTracingModule>
  ]);

  const processor = new LangfuseSpanProcessor({
    publicKey: env.LANGFUSE_PUBLIC_KEY,
    secretKey: env.LANGFUSE_SECRET_KEY,
    baseUrl: env.LANGFUSE_BASE_URL,
    environment: env.VERCEL_ENV ?? env.NODE_ENV,
    release: env.VERCEL_GIT_COMMIT_SHA,
    exportMode: env.LANGFUSE_EXPORT_MODE === "batched" ? "batched" : "immediate",
    mediaUploadEnabled: false,
    mask: ({ data }) => data
  });

  const sdk = new NodeSDK({ spanProcessors: [processor] });
  sdk.start();

  return { tracing, processor };
}

export async function getLangfuseRuntime(
  env: NodeJS.ProcessEnv = process.env
): Promise<LangfuseRuntime | undefined> {
  runtimePromise ??= loadRuntime(env);
  return runtimePromise;
}

export function createNoopTracer(): Tracer {
  return {
    active: async (_name, _type, _attributes, fn) => fn({ update: () => undefined }),
    flush: async () => undefined
  };
}

export async function createLangfuseTracer(
  env: NodeJS.ProcessEnv = process.env
): Promise<Tracer> {
  const runtime = await getLangfuseRuntime(env);
  if (!runtime) return createNoopTracer();

  return {
    active: async (name, type, attributes, fn) => {
      const startActive = runtime.tracing.startActiveObservation as <T>(
        observationName: string,
        callback: (observation: { update(attributes: TraceAttributes): void }) => Promise<T>,
        options: { asType: TraceObservationType }
      ) => Promise<T>;

      return startActive(
        name,
        async (observation) => {
          observation.update(attributes);
          try {
            const result = await fn(observation);
            return result;
          } catch (error) {
            observation.update({
              level: "ERROR",
              statusMessage: error instanceof Error ? error.message : "Trace operation failed"
            });
            throw error;
          }
        },
        toLangfuseType(type)
      );
    },
    flush: async () => {
      await runtime.processor.forceFlush();
    }
  };
}
