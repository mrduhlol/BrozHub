export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Redirect /brozhub -> /brozhub/ so relative ./logo.png resolves under /brozhub/
    if (url.pathname === '/brozhub') {
      return Response.redirect(`${url.origin}/brozhub/${url.search}`, 301);
    }

    if (url.pathname.startsWith('/brozhub/')) {
      const subPath = url.pathname.slice('/brozhub'.length);
      url.pathname = subPath === '/' ? '/' : subPath;
    }

    const res = await env.ASSETS.fetch(new Request(url.toString(), request));
    if (res.status === 404) {
      url.pathname = '/';
      return env.ASSETS.fetch(new Request(url.toString(), request));
    }
    return res;
  },
};
