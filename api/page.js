import { handlePage } from '../server/pages.js';
import { vercelEnv, originalRequest } from '../server/vercel.js';
import template from '../server/template.generated.js';

export default { fetch: (request) => handlePage(originalRequest(request), vercelEnv(), template) };
