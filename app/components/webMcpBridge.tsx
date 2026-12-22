"use client";

import { useEffect } from "react";
import { offerWebMcpTools } from "../../lib/agent/webMcp";

/** Offers Whether's tools to an AI agent working in the reader's browser, on every page. */
export const WebMcpBridge = () => {
  useEffect(() => offerWebMcpTools(window, document), []);

  return null;
};
