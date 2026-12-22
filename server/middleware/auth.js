import prisma from '../config/db.js';
import { verifyToken } from '../utils/jwt.js';

export async function authenticate(req, res, next) {
  const header = req.headers.authorization;

  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Authentication required'
    });
  }

  let decoded;

  try {
    decoded = verifyToken(header.slice(7));
  } catch {
    return res.status(401).json({
      error: 'Invalid or expired token'
    });
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      name: true,
      email: true,
      role: true
    }
  });

  if (!user) {
    return res.status(401).json({
      error: 'User not found'
    });
  }

  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({
      error: 'Admin access required'
    });
  }

  next();
}