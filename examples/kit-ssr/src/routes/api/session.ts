import type { ApiContext } from '@mikata/kit/api';
import { session } from '../../session';

/** The signed-in user, for the layout's loader on client navigation. */
export function GET({ cookies }: ApiContext) {
  return Response.json({ user: session.read(cookies) });
}
