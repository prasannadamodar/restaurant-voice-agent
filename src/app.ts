/**
 * app.ts
 *
 * The CLI presentation layer. This file's ONLY job is I/O: reading lines
 * from stdin, pushing them through the mock STT -> Orchestrator -> mock
 * TTS pipeline, and printing results. It contains zero business logic -
 * every decision about intent, state, or tool calling happens inside the
 * orchestrator. This separation is what makes it possible to later swap
 * this CLI for a real voice interface (e.g. a WebSocket audio stream)
 * without touching the agent layer at all.
 */

import * as readline from "readline";
import { Orchestrator } from "./agent/orchestrator";
import { SpeechToTextEngine } from "./mock/stt";
import { TextToSpeechEngine } from "./mock/tts";
import { rootLogger } from "./utils/logger";

const logger = rootLogger.child("App");

export class RestaurantVoiceAgentApp {
  constructor(
    private readonly orchestrator: Orchestrator,
    private readonly stt: SpeechToTextEngine,
    private readonly tts: TextToSpeechEngine
  ) {}

  /** Runs the interactive CLI loop until the user types "exit"/"quit" or
   * triggers the Goodbye intent. */
  async run(): Promise<void> {
    const session = this.orchestrator.startSession();
    // eslint-disable-next-line no-console
    console.log("=".repeat(70));
    // eslint-disable-next-line no-console
    console.log("🍽️  Restaurant Steward Voice Agent");
    // eslint-disable-next-line no-console
    console.log("=".repeat(70));
    // eslint-disable-next-line no-console
    console.log('Type your message and press Enter. Type "exit" to quit.\n');

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: "Customer: ",
      terminal: false,
    });

    // We process lines strictly one-at-a-time through an internal queue
    // rather than relying on readline's own pause/resume timing, since
    // Node's "close" event fires as soon as stdin reaches EOF (e.g. when
    // input is piped from a file) even if earlier "line" events are
    // still being processed asynchronously. Queueing guarantees every
    // buffered line is fully handled, in order, before the process ends.
    const queue: string[] = [];
    let processing = false;
    let inputEnded = false;
    let exitRequested = false;

    const maybeShutdown = (): void => {
      if (inputEnded && !processing && queue.length === 0) {
        // eslint-disable-next-line no-console
        console.log("\nThank you for visiting. Goodbye! 👋");
        process.exit(0);
      }
    };

    const processQueue = async (): Promise<void> => {
      if (processing) return;
      processing = true;

      while (queue.length > 0 && !exitRequested) {
        const line = queue.shift()!;
        const input = line.trim();

        if (input.toLowerCase() === "exit" || input.toLowerCase() === "quit") {
          exitRequested = true;
          break;
        }

        if (input.length === 0) {
          rl.prompt();
          continue;
        }

        try {
          const transcript = await this.stt.transcribe(input);
          const result = await this.orchestrator.handleTurn(session.sessionId, transcript);
          await this.tts.speak(result.spokenText);
        } catch (error) {
          logger.error("Error handling turn", error);
          // eslint-disable-next-line no-console
          console.log("Agent: I'm sorry, something went wrong on my end. Could you try again?");
        }

        rl.prompt();
      }

      processing = false;

      if (exitRequested) {
        // eslint-disable-next-line no-console
        console.log("\nThank you for visiting. Goodbye! 👋");
        process.exit(0);
      }

      maybeShutdown();
    };

    rl.on("line", (line) => {
      queue.push(line);
      void processQueue();
    });

    rl.on("close", () => {
      inputEnded = true;
      maybeShutdown();
    });

    rl.prompt();
  }
}
