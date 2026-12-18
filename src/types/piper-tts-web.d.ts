declare module "piper-tts-web" {
  export class PiperWebEngine {
    constructor(options?: {
      onnxRuntime?: unknown
      phonemizeRuntime?: unknown
      expressionRuntime?: unknown
      voiceProvider?: unknown
    })
    generate(
      text: string,
      voice: string,
      speaker?: number
    ): Promise<{ file: Blob; duration: number; phonemeData?: unknown }>
    expressions(
      phonemeData: unknown,
      duration?: number
    ): Promise<unknown>
    destroy(): void
  }

  export class OnnxWebRuntime {
    constructor(options?: {
      ort?: unknown
      basePath?: string
      numThreads?: number
    })
    destroy(): void
  }

  export class PhonemizeWebRuntime {
    constructor(options?: {
      provider?: unknown
      basePath?: string
    })
    destroy(): void
  }

  export class RemoteVoiceProvider {
    constructor(options?: {
      provider?: unknown
      baseUrl?: string
      separator?: string
    })
    list(): Promise<unknown>
    fetch(voice: string): Promise<unknown[]>
    destroy(): void
  }

  export class HuggingFaceVoiceProvider extends RemoteVoiceProvider {}

  export class PiperWebWorkerEngine extends PiperWebEngine {}
}
