import { useCallback, useEffect } from "react";
import { matchPath, useLocation, useNavigate } from "react-router";
import { DEFAULT_ADMIN_PAGE, findAdminPage } from "./nav.js";

/*
  Admin panel routing on the app router: /admin/<page>. A refresh or a
  shared link lands on the same section; unknown sections fall back to the
  default one. (Old #/admin/<page> links are redirected at boot — see
  legacyRedirect in src/app/routes.js.)
*/
export const ADMIN_PATH = "/admin";

export const adminHref = (id) => `${ADMIN_PATH}/${id}`;

export function useAdminRoute() {
  const location = useLocation();
  const nav = useNavigate();
  const id = matchPath(`${ADMIN_PATH}/:section`, location.pathname)?.params.section;
  const page = findAdminPage(id) ? id : DEFAULT_ADMIN_PAGE;

  // Entering the panel without a (valid) section in the URL: write the default one.
  useEffect(() => {
    if (id !== page) nav(adminHref(page), { replace: true });
  }, [id, page, nav]);

  const navigate = useCallback((next) => {
    if (findAdminPage(next)) nav(adminHref(next));
  }, [nav]);

  return [page, navigate];
}
