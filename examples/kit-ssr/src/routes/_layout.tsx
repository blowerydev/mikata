import { routeOutlet } from '@mikata/router';
import { useLoaderData, type LoadContext } from '@mikata/kit/loader';
import { Nav } from '../components/Nav';
import { session, type SessionData } from '../session';

export async function load({ cookies, signal }: LoadContext): Promise<{ user?: SessionData }> {
  if (import.meta.env.SSR) return { user: session.read(cookies) };
  // On client navigation this runs in the browser, which can't read the
  // HttpOnly session cookie. Ask the server instead.
  const response = await fetch('/api/session', { signal });
  return response.json();
}

export default function Layout() {
  const data = useLoaderData<typeof load>();
  return (
    <div>
      <h1>Mikata Kit SSR</h1>
      <p class="auth">
        {data()?.user
          ? `Hello, ${data()!.user!.name}!`
          : 'Not logged in.'}
      </p>
      <Nav />
      {routeOutlet()}
      <footer>layout footer</footer>
    </div>
  );
}
