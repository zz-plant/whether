import { mock } from "bun:test";
import { isValidElement, type ComponentProps, type ElementType, type ReactElement, type ReactNode } from "react";
import { renderToReadableStream } from "react-dom/server";
import * as nextNavigation from "next/navigation";

const mockAny: any = mock;
const realNavigation = { ...nextNavigation };

/**
 * Gives client components the router a render outside a request lacks. `mock.module` is
 * process-wide, so the real module is spread and only the three hooks are replaced.
 */
export const mountRouter = (pathname = "/", search = ""): void => {
  mockAny.module("next/navigation", () => ({
    ...realNavigation,
    usePathname: () => pathname,
    useSearchParams: () => new URLSearchParams(search),
    useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  }));
};

/** The finished HTML of a page or an async component, every Suspense boundary resolved. */
export const renderToHtml = async (node: ReactNode): Promise<string> => {
  const stream = await renderToReadableStream(node);
  await stream.allReady;
  return await new Response(stream).text();
};

/** Visits every element of a tree in document order, the ones passed as props included. */
const forEachElement = (tree: ReactNode, visit: (element: ReactElement) => void): void => {
  const seen = new Set<object>();
  const walk = (value: unknown): void => {
    if (typeof value !== "object" || value === null || seen.has(value)) return;
    seen.add(value);
    if (isValidElement(value)) {
      visit(value);
      walk(value.props);
      return;
    }
    Object.values(value).forEach(walk);
  };
  walk(tree);
};

/**
 * The props a page hands each mount of a component, in document order. For what no server render
 * shows: a component that draws nothing until it reads the browser, or a prop that crosses to the
 * client. Everything a reader can see belongs in a rendered assertion.
 */
export const propsHandedTo = <Component extends ElementType>(tree: ReactNode, component: Component): ComponentProps<Component>[] => {
  const found: ComponentProps<Component>[] = [];
  forEachElement(tree, (element) => {
    if (element.type === component && isValidElement<ComponentProps<Component>>(element)) found.push(element.props);
  });
  return found;
};

/** The components a page mounts, in document order, each named once however often it is mounted. */
export const mountOrder = (tree: ReactNode, components: readonly ElementType[]): ElementType[] => {
  const found: ElementType[] = [];
  forEachElement(tree, (element) => {
    const component = components.find((candidate) => candidate === element.type);
    if (component && !found.includes(component)) found.push(component);
  });
  return found;
};
