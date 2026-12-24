/** The container's one job: answer GET /check with a report. It holds no keys and reads only public pages. */
import { createServer } from "node:http";
import { checkSite } from "./check.mjs";

createServer(async (request, response) => {
  if (request.url !== "/check") {
    response.writeHead(request.url === "/ready" ? 200 : 404).end();
    return;
  }
  try {
    const report = await checkSite({ site: process.env.CHECK_SITE, ignoreHTTPSErrors: process.env.CHECK_SELF_SIGNED === "1" });
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(report));
  } catch (error) {
    response.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ error: error instanceof Error ? error.message : "The check failed." }));
  }
}).listen(8080, "0.0.0.0");
