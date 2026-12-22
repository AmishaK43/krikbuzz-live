import 'dotenv/config';
import jwt from 'jsonwebtoken';

const SECRET = process.env.JWT_SECRET;

if (!SECRET || SECRET.length < 32 ||
    SECRET === 'REPLACE_WITH_YOUR_GENERATED_SECRET') {
  throw new Error('A secure JWT_SECRET is required');
}

export function generateToken(user) {
  return jwt.sign(
    { sub: user.id },
    SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '7d',
      issuer: 'krikbuzz-live'
    }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, SECRET, {
    algorithms: ['HS256'],
    issuer: 'krikbuzz-live'
  });
}