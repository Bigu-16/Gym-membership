import { Suspense, lazy, useEffect, useState } from 'react';
import { appKindFromServer, pathKind, rememberedAppKind, showAddressFor } from './appKind';

// Each tenant (gym) has its own app. They share nothing but this loader and the sign-in API:
// the server says which tenant the signed-in account belongs to, and only that app is loaded.
const GymRoot = lazy(() => import('./GymRoot.jsx'));
const TkdRoot = lazy(() => import('./tkd/TkdRoot.jsx'));

function Loading() {
  return <div role="status" style={{ padding: '3rem', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>Loading…</div>;
}

export default function Root() {
  const [kind, setKind] = useState(null);
  useEffect(() => {
    let alive = true;
    appKindFromServer().then((fromServer) => {
      if (!alive) return;
      // Signed in: the account decides. Not signed in: the address decides (/taekwondo or /),
      // except that a computer last used by the taekwondo desk goes straight to its sign-in page.
      const signedOut = pathKind() === 'gym' && rememberedAppKind() === 'taekwondo' ? 'taekwondo' : pathKind();
      const next = fromServer || signedOut;
      showAddressFor(next);
      setKind(next);
    });
    return () => { alive = false; };
  }, []);
  if (!kind) return <Loading />;
  return (
    <Suspense fallback={<Loading />}>
      {kind === 'taekwondo' ? <TkdRoot /> : <GymRoot />}
    </Suspense>
  );
}
