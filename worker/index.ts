import {refreshFeed,readFeed} from '../lib/release-feed';
import {released} from '../lib/update-notices';
import { route } from "../lib/reviews";
import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

const worker = {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    const path = new URL(request.url).pathname;
    if(path==='/api/release-status'){
      if(!request.headers.get('oai-authenticated-user-id'))return Response.json({error:'Sign in.'},{status:401})
      if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}})
      return (async()=>{await refreshFeed(env.DB);return Response.json({...await readFeed(env.DB),installed_server:released,installed_client:'unknown'},{headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})})()
    }
    if(path==='/mcp'&&request.method==='POST'&&request.headers.get('oai-authenticated-user-id'))ctx.waitUntil(refreshFeed(env.DB))

    if (["/mcp","/api/reviews","/api/workspace","/api/references","/api/tools"].includes(path) || path.startsWith("/play/") || path.startsWith("/preview/")) return route(request,env.DB);
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
  },
};

export default worker;
