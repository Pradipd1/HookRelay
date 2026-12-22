import { verifyAccessToken } from '../utils/jwt';

export function wsAuthMiddleware(socket: any, next: (err?: Error) => void) {
  const token = socket.handshake.auth.token || socket.handshake.query.token;

  if (!token) {
    return next(new Error('Authentication required'));
  }

  const payload = verifyAccessToken(token);

  if (!payload) {
    return next(new Error('Invalid or expired token'));
  }

  socket.data.userId = payload.sub;
  socket.data.email = payload.email;
  socket.data.role = payload.role;

  next();
}