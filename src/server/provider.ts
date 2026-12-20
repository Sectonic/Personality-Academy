export const useGemini = () => process.env.PA_CHAT_PROVIDER === 'gemini'
export const configured = () => !!(useGemini() ? process.env.GEMINI_API_KEY : process.env.TINKER_API_KEY)
