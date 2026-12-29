
import { EventParser } from "@coral-xyz/anchor";
import { programId, program } from "./anchor";

export function decodeAnchorEvents(logs: string[]) {
  const parser = new EventParser(programId, program.coder);
  const events: Array<{ name: string; data: any }> = [];
  for (const evt of parser.parseLogs(logs)) {
    events.push({ name: evt.name, data: evt.data });
  }
  return events;
}
