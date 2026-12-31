import { Navigate, useLocation, useSearchParams } from 'react-router';
import { useMe } from '../api';
import { startPath } from '../me';

/** Sends people from the site's address to the page they start with. */
export function StartPage() {
  const me = useMe();
  const [params] = useSearchParams();
  const { search } = useLocation();
  // The calendar used to be here, and links to its weeks may still be around.
  return <Navigate to={params.has('date') ? `/calendar${search}` : startPath(me)} replace />;
}
