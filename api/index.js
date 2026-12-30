import { handle } from '../src/index.js';

// vercel.json이 /api/ 아래 모든 주소를 여기로 보내면서 원래 주소를 __path에 담는다.
export default {
  fetch(req) {
    const url = new URL(req.url), path = url.searchParams.get('__path');
    if (path !== null) { url.pathname = `/api/${path}`; url.searchParams.delete('__path'); }
    return handle(new Request(url, req), process.env);
  },
};
