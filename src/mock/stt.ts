/**
 * stt.ts (Mock Speech-to-Text)
 *
 * Simulates a speech-to-text provider boundary. In this CLI-based
 * assessment, "audio" is represented simply as the raw string the user
 * typed - transcribe() exists so the rest of the system (orchestrator and
 * above) never has to know whether it's talking to a real STT engine
 * (Whisper, Deepgram, etc.) or this mock.
 *
 * Swapping to a real provider means implementing this same interface
 * (SpeechToTextEngine) against an actual audio buffer/stream input and
 * wiring it up in main.ts - no other file needs to change.
 */

import { rootLogger } from "../utils/logger";

const logger = rootLogger.child("MockSTT");

/** Abstraction every STT engine (mock or real) must implement. */
export interface SpeechToTextEngine {
  transcribe(audio: string): Promise<string>;
}

export class MockSpeechToText implements SpeechToTextEngine {
  /**
   * In production this would accept an audio buffer/stream and return a
   * transcribed string from a real ASR model. Here, "audio" is already
   * text (typed by the user in the CLI), so we simply pass it through
   * after light normalization - simulating the latency and output shape
   * of a real STT call.
   */
  async transcribe(audio: string): Promise<string> {
    logger.debug("Transcribing audio input", { length: audio.length });
    const transcript = audio.trim();
    logger.debug("Transcription complete", { transcript });
    return transcript;
  }
}
