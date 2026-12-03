// A fake Verda client for tests. No network.
import type Anthropic from "@anthropic-ai/sdk";
import type { VerdaClient } from "../verda";

type Step = Anthropic.Message | Error;

export function message(
  content: unknown[],
  usage: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number } = {},
): Anthropic.Message {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "test",
    content,
    stop_reason: "tool_use",
    stop_sequence: null,
    usage: {
      input_tokens: usage.input_tokens ?? 100,
      output_tokens: usage.output_tokens ?? 10,
      cache_read_input_tokens: usage.cache_read_input_tokens ?? 0,
      cache_creation_input_tokens: 0,
    },
  } as unknown as Anthropic.Message;
}

export function toolUse(name: string, input: unknown) {
  return { type: "tool_use", id: "toolu_test", name, input };
}

/** Returns a client that plays the given steps in order and records each request. */
export function fakeClient(steps: Step[]) {
  const calls: Anthropic.MessageStreamParams[] = [];
  let finalMessageCalls = 0;
  const client: VerdaClient = {
    messages: {
      stream(params) {
        calls.push(params);
        const step = steps[calls.length - 1];
        return {
          async finalMessage() {
            finalMessageCalls++;
            if (!step) throw new Error("fake client ran out of steps");
            if (step instanceof Error) throw step;
            return step;
          },
        };
      },
    },
  };
  return { client, calls, finalMessageCalls: () => finalMessageCalls };
}
