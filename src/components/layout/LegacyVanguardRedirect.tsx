import { Navigate, useLocation } from "react-router-dom";

interface LegacyVanguardRedirectProps {
  prefix: string;
}

export function LegacyVanguardRedirect({ prefix }: LegacyVanguardRedirectProps) {
  const location = useLocation();
  const suffix = location.pathname.startsWith(prefix)
    ? location.pathname.slice(prefix.length)
    : location.pathname;
  const target = `/vanguard${suffix}${location.search}${location.hash}`;
  return <Navigate to={target} replace />;
}

export default LegacyVanguardRedirect;
