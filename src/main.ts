/**
 * main.ts
 *
 * Composition root. This is the only file that instantiates concrete
 * implementations (mock STT/TTS/LLM, services, tools via the
 * orchestrator) and wires them together via constructor injection. To
 * swap a mock for a real provider in production, this is the only file
 * that needs to change - every downstream module depends on interfaces,
 * not concrete classes.
 */

import { RestaurantVoiceAgentApp } from "./app";
import { Orchestrator } from "./agent/orchestrator";
import { IntentRecognizer } from "./agent/intentRecognizer";
import { StateManager } from "./agent/stateManager";
import { ResponseGenerator } from "./agent/responseGenerator";

import { MenuService } from "./services/menuService";
import { OrderService } from "./services/orderService";
import { ConversationService } from "./services/conversationService";

import { MockSpeechToText } from "./mock/stt";
import { MockTextToSpeech } from "./mock/tts";
import { MockLanguageModel } from "./mock/llm";

function bootstrap(): RestaurantVoiceAgentApp {
  // --- Data / Services ------------------------------------------------
  const menuService = new MenuService();
  const orderService = new OrderService();
  const conversationService = new ConversationService();

  // --- Mock provider boundaries (swap these for production) -----------
  const stt = new MockSpeechToText();
  const tts = new MockTextToSpeech();
  const llm = new MockLanguageModel();

  // --- Agent layer ------------------------------------------------------
  const stateManager = new StateManager(orderService, conversationService);
  const intentRecognizer = new IntentRecognizer(llm);
  const responseGenerator = new ResponseGenerator();

  const orchestrator = new Orchestrator(
    intentRecognizer,
    stateManager,
    responseGenerator,
    menuService,
    orderService
  );

  return new RestaurantVoiceAgentApp(orchestrator, stt, tts);
}

async function main(): Promise<void> {
  const app = bootstrap();
  await app.run();
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Fatal error starting Restaurant Voice Agent:", error);
  process.exit(1);
});
