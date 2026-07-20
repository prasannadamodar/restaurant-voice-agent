/**
 * tts.ts (Mock Text-to-Speech)
 *
 * Simulates a text-to-speech provider boundary. Real implementations
 * (ElevenLabs, Azure, etc.) would synthesize an audio buffer/stream here;
 * this mock prints a synthesis notice and the final text to the console,
 * which is sufficient to demonstrate that the orchestrator's output is
 * correctly routed to the "voice" layer.
 */

import { rootLogger } from "../utils/logger";

const logger = rootLogger.child("MockTTS");

/** Abstraction every TTS engine (mock or real) must implement. */
export interface TextToSpeechEngine {
  speak(text: string): Promise<void>;
}

export class MockTextToSpeech implements TextToSpeechEngine {
  /**
   * In production this would call a real TTS provider and stream/play
   * audio. Here we simulate that boundary explicitly so it's obvious in
   * the CLI output that the response passed through a "voice synthesis"
   * step rather than being printed directly by the orchestrator.
   */
  async speak(text: string): Promise<void> {
    logger.debug("Synthesizing voice for response", { length: text.length });
    // eslint-disable-next-line no-console
    console.log("\n🔊 Synthesizing voice...");
    // eslint-disable-next-line no-console
    console.log(`Agent: ${text}\n`);
  }
}
