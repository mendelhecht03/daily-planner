// "Build my routine with AI" settings.
//
// The AI helper needs a small server that holds the Claude API key (ai-proxy/, a Cloudflare Worker; setup in
// README.md under "Build my routine with AI"). The key never goes in this file: anything here is public.
// While url is null the feature is hidden and nothing is sent anywhere.
//
// window.PLANNER_AI = { url: "https://planner-ai.YOUR-NAME.workers.dev/" };
window.PLANNER_AI = { url: "https://planner-ai.mendelhecht16.workers.dev/" };
