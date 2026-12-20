import { createOpenAICompatible } from '@ai-sdk/openai-compatible'

export const checkpoint =
  'thinkingmachines/Inkling-2-Small:peft:262144:serving;tinker://3fc6b080-7df9-5f24-8eb6-154c2ed700ab:train:0/sampler_weights/voice-recovery-292'

export function chatModel() {
  const provider = createOpenAICompatible({
    name: 'tinker',
    apiKey: process.env.TINKER_API_KEY,
    baseURL: 'https://serving.thinkingmachines.dev/prod/oai/api/v1',
    includeUsage: true,
    transformRequestBody: (body) => ({ ...body, tools: toolSchemas(body.tools), reasoning_effort: 0.1 }),
  })
  return provider.chatModel(process.env.TINKER_MODEL?.trim() || checkpoint)
}

// This checkpoint sometimes copies JSON Schema constraints into function arguments.
// Keep the validation in Zod, but send only the structural schema and descriptions.
export function toolSchemas(tools: unknown) {
  return (
    tools &&
    JSON.parse(
      JSON.stringify(tools, (key, value) =>
        /^(?:minItems|maxItems|minLength|maxLength|minimum|maximum|pattern|\$schema|additionalProperties)$/.test(key)
          ? undefined
          : value,
      ),
    )
  )
}
