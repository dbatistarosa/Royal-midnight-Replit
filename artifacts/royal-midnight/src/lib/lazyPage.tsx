import { lazy, type ComponentType } from "react";

const pages: Array<{ path: string; preload: () => Promise<void> }> = [];

/**
 * A public page kept in its own file, so visitors download only the page they
 * open. Unlike React.lazy, once preloaded it renders at once: the build can
 * write its HTML and the browser can attach to it without a loading state.
 */
export function lazyPage(path: string, load: () => Promise<{ default: ComponentType }>) {
  let Ready: ComponentType | null = null;
  const Later = lazy(load);
  pages.push({ path, preload: async () => { Ready = (await load()).default; } });
  return function Page() {
    return Ready ? <Ready /> : <Later />;
  };
}

/** Load the code of one page, or of all of them when no path is given. */
export async function preloadPages(path?: string): Promise<void> {
  const clean = path?.replace(/(.)\/$/, "$1");
  await Promise.all(pages.filter((p) => clean === undefined || p.path === clean).map((p) => p.preload()));
}
