import { Request, Response, NextFunction } from 'express';
import { getSupabase } from '../config/supabase.js';
import { env } from '../config/env.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name?: string;
  role: 'admin' | 'volunteer';
  isActive?: boolean;
  eventId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

/**
 * Validates the caller's identity using Supabase JWT Bearer token.
 * Never trusts client-supplied headers without cryptographic server verification.
 */
export async function authenticateToken(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  const supabase = getSupabase();

  if (supabase && token) {
    try {
      const { data: { user }, error } = await supabase.auth.getUser(token);

      if (error || !user) {
        return res.status(401).json({
          success: false,
          code: 'UNAUTHORIZED',
          error: 'Invalid or expired session token. Please sign in again.'
        });
      }

      // Check root admin email
      const userEmail = user.email?.toLowerCase() || '';
      const isRootAdmin = userEmail === 'ecellniet@niet.co.in';

      // Look up assigned role, active status, and name in database (event_staff table)
      const { data: staffData } = await supabase
        .from('event_staff')
        .select('name, role, is_active, event_id')
        .or(`user_id.eq.${user.id},email.eq.${userEmail}`)
        .order('role', { ascending: true }) // admin comes before volunteer alphabetically
        .limit(1)
        .maybeSingle();

      const role: 'admin' | 'volunteer' = (isRootAdmin || staffData?.role === 'admin') ? 'admin' : 'volunteer';
      const isActive: boolean = isRootAdmin || (staffData ? staffData.is_active !== false : false);
      const eventId: string | undefined = staffData?.event_id;
      const userName = staffData?.name || user.user_metadata?.name || user.user_metadata?.display_name || (isRootAdmin ? 'Tech Head' : userEmail.split('@')[0]);

      req.user = {
        id: user.id,
        email: userEmail,
        name: userName,
        role,
        isActive,
        eventId
      };

      return next();
    } catch (err: any) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_FAILED',
        error: 'Authentication failed: ' + err.message
      });
    }
  }

  // Fallback for local testing / demo mode only in non-production environments
  if (env.NODE_ENV !== 'production') {
    const demoRole = req.headers['x-demo-role'] as string | undefined;
    if (demoRole === 'admin' || demoRole === 'volunteer') {
      req.user = {
        id: demoRole === 'admin' ? '193b0095-bdff-4759-adcb-22ead6140a05' : 'vol-demo-01',
        email: demoRole === 'admin' ? 'ecellniet@niet.co.in' : 'volunteer@ecellniet.com',
        role: demoRole
      };
      return next();
    }
  }

  return res.status(401).json({
    success: false,
    code: 'UNAUTHORIZED',
    error: 'Missing Authorization header. Sign in required.'
  });
}

/**
 * Optional authentication token middleware.
 * If token is present, sets req.user. If not, continues without error.
 */
export async function optionalAuthenticateToken(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (token) {
    return authenticateToken(req, res, () => next());
  }

  if (env.NODE_ENV !== 'production') {
    const demoRole = req.headers['x-demo-role'] as string | undefined;
    if (demoRole === 'admin' || demoRole === 'volunteer') {
      return authenticateToken(req, res, () => next());
    }
  }

  return next();
}

/**
 * Strict role-checking middleware.
 * Guarantees that only verified Admins can perform sensitive actions.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      error: 'Authentication required'
    });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN',
      error: 'Security violation: Admin privileges are required to perform this action.'
    });
  }

  next();
}

/**
 * Verifies caller has staff access (either Admin or Volunteer) to perform gate check-ins.
 */
export function requireStaff(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      error: 'Authentication required'
    });
  }

  if (req.user.role !== 'admin' && req.user.role !== 'volunteer') {
    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN',
      error: 'Security violation: Event staff authorization required.'
    });
  }

  // Strict backend check: Terminated volunteer accounts are blocked from gate operations
  if (req.user.role === 'volunteer' && req.user.isActive === false) {
    return res.status(403).json({
      success: false,
      code: 'VOLUNTEER_TERMINATED',
      error: 'Access Denied: Your volunteer gate access has been terminated by an administrator.'
    });
  }

  next();
}
