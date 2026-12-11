export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      return Response.json({status:"ok",backend:"emania-v0.3-foundation"}, {headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
    }
    if (url.pathname.startsWith("/api/")) return Response.json({error:"Not found"},{status:404,headers:{"Cache-Control":"no-store"}});
    return env.ASSETS.fetch(request);
  }
};
