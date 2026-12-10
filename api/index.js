import { handleApi } from '../server/app.js';
import { vercelEnv, originalRequest } from '../server/vercel.js';

export default { fetch: (request) => handleApi(originalRequest(request, '/api'), vercelEnv()) };
