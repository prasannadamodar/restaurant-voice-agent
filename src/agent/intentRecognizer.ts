/**
 * intentRecognizer.ts
 *
 * Thin reasoning layer between the raw transcript and the orchestrator.
 * Delegates the actual classification work to the injected LanguageModel
 * (mock or real), but owns the responsibility of building the
 * `contextHint` passed into it and applying the confidence threshold
 * that decides whether the orchestrator should proceed or ask for
 * clarification.
 */

import { LanguageModel } from "../mock/llm";
import { IntentRecognitionResult, SessionState } from "../types/conversation";
import { MIN_INTENT_CONFIDENCE } from "../utils/constants";
import { rootLogger } from "../utils/logger";

const logger = rootLogger.child("IntentRecognizer");

export class IntentRecognizer {
  constructor(private readonly languageModel: LanguageModel) {}

  /**
   * Classifies a transcript into an IntentRecognitionResult, using the
   * session's lastReferencedItem (if any) as a context hint so the LLM
   * layer can resolve anaphoric utterances like "add one more".
   */
  async recognize(transcript: string, session: SessionState): Promise<IntentRecognitionResult> {
    const contextHint = session.lastReferencedItem?.name;
    const interpretation = await this.languageModel.interpret(transcript, contextHint);

    logger.debug("Intent recognized", {
      transcript,
      intent: interpretation.intent,
      confidence: interpretation.confidence,
    });

    return {
      intent: interpretation.intent,
      entities: interpretation.entities,
      confidence: interpretation.confidence,
      rawTranscript: transcript,
    };
  }

  /** Whether the orchestrator should trust this result and act on it
   * directly, versus asking a clarifying question first. */
  isConfident(result: IntentRecognitionResult): boolean {
    return result.confidence >= MIN_INTENT_CONFIDENCE;
  }
}
