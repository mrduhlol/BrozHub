export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Strip /brozhub prefix so static assets in dist/ resolve cleanly
    if (url.pathname === '/brozhub') {
      url.pathname = '/index.html';
    } else if (url.pathname.startsWith('/brozhub/')) {
      url.pathname = url.pathname.slice('/brozhub'.length) || '/index.html';
    }

    const res = await env.ASSETS.fetch(new Request(url.toString(), request));
    if (res.status === 404) {
      url.pathname = '/index.html';
      return env.ASSETS.fetch(new Request(url.toString(), request));
    }
    return res;
  },
};
