/* The two ElevenLabs voices Brian can pick for spoken answers (Jake's names for them). */
export const VOICES = {
  doug: { id: "nPczCjzI2devNBz1zQrb", label: "Jarvis" },
  betty: { id: "XrExE9yKIg1WjnnlVkGX", label: "Betty" },
} as const;
export type VoiceName = keyof typeof VOICES;
