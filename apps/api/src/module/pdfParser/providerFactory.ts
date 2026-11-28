import { AppError } from '../../lib/errorHandler.js';
import { DatalabServiceProvider } from './providers/datalabService.provider.js';
import { ExtendServiceProvider } from './providers/extendService.provider.js';
import { LlamaServiceProvider } from './providers/llmaIndexService.provider.js';
import { ReductoServiceProvider } from './providers/rediuctoService.provider.js';
import { UnsiloedService } from './providers/unsiloadService.provider.js';
import { UnstructuredServiceProvider } from './providers/unstructuredService.provider.js';

export const providerFactories = {
  DATALAB: () => new DatalabServiceProvider(),
  LLMAINDEX: () => new LlamaServiceProvider(),
  REDUCTO: () => new ReductoServiceProvider(),
  UNSTRUCTURED: () => new UnstructuredServiceProvider(),
  UNSILOED: () => new UnsiloedService(),
  EXTEND: () => new ExtendServiceProvider(),
} as const;

export type ProviderKey = keyof typeof providerFactories;
export type ProviderInstances = {
  [K in ProviderKey]: ReturnType<(typeof providerFactories)[K]>;
};

const services: Partial<ProviderInstances> = {};

export function getService<K extends ProviderKey>(provider: K): ProviderInstances[K] {
  const cached = services[provider];
  if (cached) return cached;

  const factory = providerFactories[provider];
  if (!factory) {
    throw new AppError(
      500,
      `Unsupported provider: ${provider}`,
      'INVALID_PROVIDER'
    );
  }

  try {
    const instance = factory() as ProviderInstances[K];
    services[provider] = instance;
    return instance;
  } catch (err) {
    if (err instanceof AppError) throw err;
    const message =
      err instanceof Error
        ? err.message
        : `Provider ${provider} is not configured`;
    throw new AppError(503, message, 'PROVIDER_NOT_CONFIGURED');
  }
}

