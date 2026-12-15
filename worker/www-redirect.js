export function redirectTarget(input) {
  const url = new URL(input);
  url.protocol = "https:";
  url.hostname = "patchmageddon.ai";
  url.port = "";
  return url.toString();
}

export default {
  async fetch(request) {
    return Response.redirect(redirectTarget(request.url), 301);
  },
};
