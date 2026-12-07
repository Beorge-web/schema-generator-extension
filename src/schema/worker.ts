import { analyzeTexts, type WorkerReply } from './analyze';

self.onmessage = (event: MessageEvent<string[]>) => {
  let reply: WorkerReply;
  try { reply = { result: analyzeTexts(event.data) }; }
  catch (error) { reply = { error: error instanceof Error ? error.message : String(error) }; }
  self.postMessage(reply);
};
